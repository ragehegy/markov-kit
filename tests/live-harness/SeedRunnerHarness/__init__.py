# Seed Runner test harness: a Live control-surface script used only for testing.
#
# It listens on 127.0.0.1:9898 (this computer only) for one JSON request per line:
#   {"cmd": "ping"}
#   {"cmd": "golden", "params": {"Roll 2": 0.6}, "bars": 2, "tempo": 120}
#   {"cmd": "spike", "device": "Seed Runner Spike", "seconds": 6, "kit": true}
# "golden" adds a temporary MIDI track with Seed Runner, a second track that records its MIDI,
# plays `bars` bars, reads the recorded notes back, deletes both tracks, restores tempo and
# launch quantization, and answers with the notes. Nothing else in the Set is touched.
# "spike" adds a temporary MIDI track with the named device and (unless "kit" is false) the
# first Drum Rack kit from Live's browser, empties one filled pad after half the time (so the device can see a kit
# change), waits, and deletes the track. The device reports its own findings.
#
# Install with `npm run test:live -- install`, then pick "SeedRunnerHarness" as a Control
# Surface in Live's Preferences (Link, Tempo & MIDI). See docs/dev/LIVE_TEST.md.

import json
import socket
import time

import Live
from _Framework.ControlSurface import ControlSurface

HOST = "127.0.0.1"
PORT = 9898
HARNESS_VERSION = 2
DEVICE_NAMES = ("Seed Runner.amxd", "Seed Runner")
QUANTIZE_1_BAR = 4  # Live.Song.Quantization.q_bar
MONITOR_OFF = 2
TIMEOUT_S = 90


def create_instance(c_instance):
    return SeedRunnerHarness(c_instance)


class SeedRunnerHarness(ControlSurface):
    def __init__(self, c_instance):
        ControlSurface.__init__(self, c_instance)
        self._server = None
        self._client = None
        self._buffer = b""
        self._job = None
        try:
            self._server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            self._server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            self._server.bind((HOST, PORT))
            self._server.listen(1)
            self._server.setblocking(False)
            self.log_message("SeedRunnerHarness listening on %s:%d" % (HOST, PORT))
        except Exception as e:  # port taken, etc.: stay inert, never break Live
            self.log_message("SeedRunnerHarness: could not listen: %s" % e)
            self._server = None

    # ---- Live calls this about every 100 ms ---------------------------------------------

    def update_display(self):
        ControlSurface.update_display(self)
        try:
            self._poll_socket()
            if self._job is not None:
                self._job.step()
                if self._job.done:
                    self._reply(self._job.result)
                    self._job = None
        except Exception as e:
            self.log_message("SeedRunnerHarness error: %s" % e)
            if self._job is not None:
                self._job.cleanup()
                self._job = None
            self._reply({"ok": False, "error": str(e)})

    def disconnect(self):
        for s in (self._client, self._server):
            try:
                if s is not None:
                    s.close()
            except Exception:
                pass
        ControlSurface.disconnect(self)

    # ---- socket ---------------------------------------------------------------------------

    def _poll_socket(self):
        if self._server is None:
            return
        if self._client is None:
            try:
                self._client, _ = self._server.accept()
                self._client.setblocking(False)
                self._buffer = b""
            except (BlockingIOError, socket.error):
                return
        if self._job is not None:
            return
        try:
            chunk = self._client.recv(65536)
            if not chunk:
                self._close_client()
                return
            self._buffer += chunk
        except (BlockingIOError, socket.error):
            return
        if b"\n" in self._buffer:
            line, _, self._buffer = self._buffer.partition(b"\n")
            self._handle(json.loads(line.decode("utf-8")))

    def _reply(self, payload):
        if self._client is None:
            return
        try:
            self._client.setblocking(True)
            self._client.sendall((json.dumps(payload) + "\n").encode("utf-8"))
        finally:
            self._close_client()

    def _close_client(self):
        try:
            self._client.close()
        except Exception:
            pass
        self._client = None
        self._buffer = b""

    # ---- commands -------------------------------------------------------------------------

    def _handle(self, request):
        cmd = request.get("cmd")
        if cmd == "ping":
            self._reply({"ok": True, "harness": HARNESS_VERSION, "live": live_version()})
        elif cmd == "golden":
            self._job = GoldenRun(self, request)
        elif cmd == "spike":
            self._job = SpikeRun(self, request)
        else:
            self._reply({"ok": False, "error": "unknown command: %s" % cmd})


def live_version():
    app = Live.Application.get_application()
    return "%d.%d.%d" % (app.get_major_version(), app.get_minor_version(), app.get_bugfix_version())


def find_device_item(browser, names=DEVICE_NAMES):
    """Breadth-first search of the User Library for a device file."""
    return find_item(browser.user_library, lambda c: c.name in names)


def find_drum_kit(browser):
    """The first loadable Drum Rack kit preset in Live's Drums browser."""
    return find_item(browser.drums, lambda c: c.name.endswith(".adg"))


def find_item(root, match):
    queue = [(root, 0)]
    while queue:
        item, depth = queue.pop(0)
        for child in item.children:
            if match(child) and child.is_loadable:
                return child
            if child.is_folder and depth < 6:
                queue.append((child, depth + 1))
    return None


class GoldenRun(object):
    """A small state machine, advanced once per update_display tick."""

    def __init__(self, surface, request):
        self.surface = surface
        self.song = surface.song()
        self.params = request.get("params") or {}
        self.bars = int(request.get("bars", 2))
        self.tempo = float(request.get("tempo", 120))
        self.done = False
        self.result = None
        self.state = "setup"
        self.started = time.time()
        self.wait_until = 0
        self.saved = {
            "tempo": self.song.tempo,
            "quantization": self.song.clip_trigger_quantization,
            "time": self.song.current_song_time,
        }
        self.source = None
        self.recorder = None
        self.slot = None
        self.record_start = None
        self.device_info = {}

    def finish(self, payload):
        self.cleanup()
        self.result = payload
        self.done = True

    def fail(self, message):
        self.finish({"ok": False, "error": message})

    def step(self):
        if time.time() - self.started > TIMEOUT_S:
            return self.fail("timed out in state %s" % self.state)
        if time.time() < self.wait_until:
            return
        getattr(self, "state_" + self.state)()

    # 1. two new tracks at the end; load the device on the first
    def state_setup(self):
        if self.song.is_playing:
            self.song.stop_playing()
        self.song.tempo = self.tempo
        self.song.clip_trigger_quantization = QUANTIZE_1_BAR
        self.song.create_midi_track(-1)
        self.source = self.song.tracks[-1]
        self.source.name = "Seed Runner test"
        self.song.create_midi_track(-1)
        self.recorder = self.song.tracks[-1]
        self.recorder.name = "Seed Runner test recorder"
        item = find_device_item(Live.Application.get_application().browser)
        if item is None:
            return self.fail("Seed Runner not found in the User Library")
        self.song.view.selected_track = self.source
        Live.Application.get_application().browser.load_item(item)
        self.state = "wait_device"
        self.wait_until = time.time() + 1.5  # let the device and markov.js start

    # 2. device loaded: set parameters, route the recorder, arm it
    def state_wait_device(self):
        devices = list(self.source.devices)
        if not devices or not devices[0].parameters:
            self.wait_until = time.time() + 0.5
            return
        device = devices[0]
        by_name = dict((p.name, p) for p in device.parameters)
        for name, value in self.params.items():
            if name not in by_name:
                return self.fail("device has no parameter named %s" % name)
            by_name[name].value = float(value)
        self.device_info = {"name": device.name, "params": dict((p.name, p.value) for p in device.parameters)}
        sources = [t for t in self.recorder.available_input_routing_types if t.display_name == self.source.name]
        if not sources:
            return self.fail("recorder can't take input from the device track")
        self.recorder.input_routing_type = sources[0]
        channels = [c for c in self.recorder.available_input_routing_channels if "Post FX" in c.display_name]
        if channels:
            self.recorder.input_routing_channel = channels[0]
        self.recorder.arm = True
        self.recorder.current_monitoring_state = MONITOR_OFF
        self.slot = self.recorder.clip_slots[0]
        self.song.current_song_time = 0.0
        self.song.start_playing()
        self.state = "launch"
        self.wait_until = time.time() + 0.3

    # 3. launch recording; it starts on the next bar (launch quantization 1 bar)
    def state_launch(self):
        self.slot.fire()
        self.state = "recording"

    # 4. note when recording starts, stop after `bars` full bars
    def state_recording(self):
        if self.record_start is None:
            if self.slot.has_clip and self.slot.clip.is_recording:
                beats_per_bar = 4.0 * self.song.signature_numerator / self.song.signature_denominator
                self.record_start = round(self.song.current_song_time / beats_per_bar - 0.5) * beats_per_bar
            return
        if self.song.current_song_time >= self.record_start + self.bars * 4.0 + 0.5:
            self.song.stop_playing()
            self.state = "read"
            self.wait_until = time.time() + 0.5

    # 5. read the notes of the full bars, then clean up
    def state_read(self):
        clip = self.slot.clip if self.slot.has_clip else None
        if clip is None:
            return self.fail("nothing was recorded")
        length = self.bars * 4.0
        notes = clip.get_notes_extended(0, 128, 0.0, length)
        out = [
            {"pitch": n.pitch, "start": n.start_time, "duration": n.duration, "velocity": int(round(n.velocity))}
            for n in notes
            if not n.mute and n.start_time < length - 0.02
        ]
        self.finish({
            "ok": True,
            "harness": HARNESS_VERSION,
            "live": live_version(),
            "device": self.device_info,
            "tempo": self.tempo,
            "bars": self.bars,
            "record_start": self.record_start,
            "notes": out,
        })

    def cleanup(self):
        try:
            if self.song.is_playing:
                self.song.stop_playing()
            for track in (self.recorder, self.source):
                if track is not None and track in list(self.song.tracks):
                    self.song.delete_track(list(self.song.tracks).index(track))
            self.song.tempo = self.saved["tempo"]
            self.song.clip_trigger_quantization = self.saved["quantization"]
            self.song.current_song_time = self.saved["time"]
        except Exception as e:
            self.surface.log_message("SeedRunnerHarness cleanup: %s" % e)


class SpikeRun(object):
    """Temporary track: a Drum Rack kit and a test device; one pad is emptied halfway."""

    def __init__(self, surface, request):
        self.surface = surface
        self.song = surface.song()
        name = request.get("device") or "Seed Runner Spike"
        self.names = (name + ".amxd", name)
        self.seconds = float(request.get("seconds", 6))
        self.with_kit = bool(request.get("kit", True))
        self.done = False
        self.result = None
        self.state = "setup"
        self.started = time.time()
        self.wait_until = 0
        self.track = None
        self.emptied = None

    def finish(self, payload):
        self.cleanup()
        self.result = payload
        self.done = True

    def fail(self, message):
        self.finish({"ok": False, "error": message})

    def step(self):
        if time.time() - self.started > TIMEOUT_S:
            return self.fail("timed out in state %s" % self.state)
        if time.time() < self.wait_until:
            return
        getattr(self, "state_" + self.state)()

    def state_setup(self):
        browser = Live.Application.get_application().browser
        kit = find_drum_kit(browser) if self.with_kit else None
        device = find_device_item(browser, self.names)
        if self.with_kit and kit is None:
            return self.fail("no Drum Rack kit found in the Drums browser")
        if device is None:
            return self.fail("%s not found in the User Library" % self.names[1])
        self.song.create_midi_track(-1)
        self.track = self.song.tracks[-1]
        self.track.name = "Seed Runner spike"
        self.song.view.selected_track = self.track
        self.kit_name = None
        if kit is not None:
            browser.load_item(kit)
            self.kit_name = kit.name
        self.device_item = device
        self.state = "load_device"
        self.wait_until = time.time() + 1.0

    def state_load_device(self):
        Live.Application.get_application().browser.load_item(self.device_item)
        self.state = "change_kit"
        self.wait_until = time.time() + self.seconds / 2

    def state_change_kit(self):
        racks = [d for d in self.track.devices if d.can_have_drum_pads]
        if racks:
            filled = [p for p in racks[0].drum_pads if len(p.chains) > 0]
            if filled:
                self.emptied = {"note": filled[0].note, "name": filled[0].name}
                filled[0].delete_all_chains()
        self.state = "finish"
        self.wait_until = time.time() + self.seconds / 2

    def state_finish(self):
        devices = [d.name for d in self.track.devices]
        self.finish({"ok": True, "harness": HARNESS_VERSION, "live": live_version(), "kit": self.kit_name, "devices": devices, "emptied": self.emptied})

    def cleanup(self):
        try:
            if self.track is not None and self.track in list(self.song.tracks):
                self.song.delete_track(list(self.song.tracks).index(self.track))
        except Exception as e:
            self.surface.log_message("SeedRunnerHarness cleanup: %s" % e)
