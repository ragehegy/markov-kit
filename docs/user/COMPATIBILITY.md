# Compatibility

Where Markov Kit runs, and where it has been tested. This page is generated from
`compat/matrix.json`; don't edit it by hand.

## Requirements

- **Live 11.0 or newer** (Max 8.1.11 or newer, which comes with Live).
- **Edition:** Live Suite, or Live Standard with the Max for Live add-on.
- **Can't run it:** Live Standard without Max for Live, Live Intro, Live Lite; Live 10 and older.

## Tested setups

| OS | Live | Max | Testing | Latest result | Notes |
|---|---|---|---|---|---|
| macOS (Apple silicon, Live under Rosetta) | Live 11.0.x | Max 8.1.11 (bundled) | Tested every release | Works with v0.1.2 | Factory and rolls scenarios, 5 runs each over 4 bars: every note matches the engine; timing 1 to 2 ms late on average, under 25 ms at worst. In earlier runs of the same build, 1 of about 18 rolls runs missed one roll hit (being investigated). |
| Windows 11 x64 | Live 11.x | Max (bundled) | Tested every release | Not tested yet |  |
| macOS or Windows 10 | Live 11.3.x | Max 8.5.x (bundled) | Best effort | Not tested yet |  |
| any | Live 12.x | Max 9.x (bundled) | Not tested by us | Works with v0.1.2 (Windows 11 on ARM in Parallels, Live 12.4.16 Suite) | Fresh-eyes test passed: install, playback, presets. Live runs under Windows on ARM emulation (Prism). A preset (.adv) saved on another computer only loads once Markov Kit.amxd is in the same User Library folder there (see the FAQ). |
| any | Live 13.x | Max (bundled) | Not tested by us | Not tested yet |  |

"Not tested by us" means it should work (same device file), but nobody has checked yet.
Running Markov Kit somewhere not listed? Tell us with a
[compatibility report](https://github.com/ragehegy/markov-kit/issues/new?template=compatibility_report.yml).
