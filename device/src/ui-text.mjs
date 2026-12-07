// Text the device shows to users, applied to the patch by `npm run build:device`.
// Live shows `title` + `text` in its Info View when the mouse is over a control.
// Keep it in plain words: the reader is a musician, not a programmer.

/** live.* controls, keyed by Long Name. shortName is what Live shows on Push and in lists. */
export const CONTROLS = {
  Steps: { shortName: 'Steps', title: 'Steps', text: 'Length of the pattern in steps. The pattern loops after this many steps.' },
  Seed: { shortName: 'Seed', title: 'Seed', text: 'The number the pattern is built from. Same seed and settings, same pattern, every time.' },
  'New Seed': { shortName: 'New', title: 'New', text: 'Build a new random pattern from a new seed.' },
  Regenerate: { shortName: 'Apply', title: 'Apply', text: 'Rebuild the pattern with your latest edits. It lights up when edits are waiting; not needed when Auto is on.' },
  Seeded: { shortName: 'Lock', title: 'Lock', text: 'On: the pattern repeats exactly. Off: a new pattern every loop, with its seed shown in the Seed box. Turning Lock back on keeps the seed that is playing.' },
  'Auto Regen': { shortName: 'Auto', title: 'Auto', text: 'On: every edit rebuilds the pattern right away (turning it on applies waiting edits). Off: edits wait for Apply.' },
  States: { shortName: 'Drums', title: 'Drums', text: 'How many drums (2 to 8). Changes apply right away. Added drums (Tom, Ride, Clap) get an equal share of every row; removing one drops the last drum.' },
  Start: { shortName: 'Start', title: 'Start State', text: 'Which state plays on the first step of the pattern.' },
  Rate: { shortName: 'Rate', title: 'Rate', text: 'Length of one step: 1/4, 1/8, 1/16 or 1/32 note. Follows Live\'s tempo.' },
  Velocity: { shortName: 'Velocity', title: 'Velocity', text: 'How hard each main hit plays (1 to 127). Applies instantly.' },
  Gate: { shortName: 'Length', title: 'Length', text: 'Note length as a share of the step. Applies instantly.' },
  Normalize: { shortName: 'Even Out', title: 'Even out', text: 'Scale every row of the matrix so it adds up to 1. The balance between cells stays the same.' },
  Reset: { shortName: 'Reset', title: 'Reset', text: 'Back to the factory state: default drums, matrix and knobs, no rules.' },
  Density: { shortName: 'Busy', title: 'Busy', text: 'Less or more silence. Works on the drum marked Rest. The chance table itself is not changed.' },
  Stickiness: { shortName: 'Repeats', title: 'Repeats (Stickiness)', text: 'Right: drums tend to repeat themselves. Left: drums change more often. The matrix itself is not changed.' },
  'Roll Count': { shortName: 'Hits', title: 'Roll Hits', text: 'How many grace hits follow a rolled note (1 to 4).' },
  'Roll Offset': { shortName: 'Where', title: 'Roll Where', text: 'Where in the step the grace hits start. 0.5 means halfway through the step.' },
  'Roll Velocity': { shortName: 'Volume', title: 'Roll Volume', text: 'How loud grace hits are, as a share of the main hit.' },
  'Remove Rule': { shortName: 'Remove Rule', title: 'Remove Rule', text: 'Delete the selected rule.' },
  'Clear Rules': { shortName: 'Clear Rules', title: 'Clear all rules', text: 'Delete all step-weight rules.' },
  Pattern: { shortName: 'Pattern', title: 'Pattern', text: 'Show or hide the pattern view next to the controls.' },
  Edit: { shortName: 'Edit', title: 'Edit', text: 'Show or hide the editor: drums, the chance table, rolls and rules.' },
  'Chance Mode': { shortName: 'Mode', title: 'Size | Edge', text: 'Size: drag a segment, the row rebalances. Edge: drag the border between two neighbours; only those two change.' },
  Page: { shortName: 'Page', title: 'Editor page', text: 'Chance: the next-drum chances. Rolls: extra hits per drum. Rules: favour or block a drum on chosen steps. Drums: names, notes, rest and start drum.' },
};

for (let i = 1; i <= 8; i += 1) {
  CONTROLS[`Roll ${i}`] = {
    shortName: `Roll ${i}`,
    title: `Roll ${i}`,
    text: `Chance that a hit on this drum (row ${i} of the Drums table) gets quick extra hits after it, like a drag or flam. 0 = never, 1 = every time.`,
  };
}

/** Other UI objects, keyed by Scripting Name. A trailing * matches a numbered family (cell_0_0 ...). */
export const OBJECTS = {
  chance_view: { title: 'Next drum', text: 'One bar per drum: how likely each drum is to play next. Drag a coloured segment to change it (Size or Edge mode). Click a row to read its numbers below.' },
  'start_*': { title: 'Start', text: 'The drum that plays on step 1. Pick one.' },
  'note_name_*': { title: 'Note name', text: 'The note as Live names it (36 = C1). "off" = this drum is silent.' },
  'row_name_*': { title: 'Drum now', text: 'Row = the drum playing now; the numbers are the chances of each next drum.' },
  drum_chips: { title: 'Drum colours', text: 'Each drum keeps this colour in the pattern view and on its roll slider. The rest drum is grey.' },
  version_label: { title: 'Version', text: 'Seed Runner version.' },
  pattern_view: { title: 'Pattern', text: 'The pattern: one row per drum, one cell per step. Coloured = the drum plays; a notch = it rolls; the bright column is the step playing now. Dimmed while edits wait for Apply. Long patterns show 32 steps at a time. On the Rules page, rings mark the selected rule\'s steps: click a step to add or remove it.' },
  status: { title: 'Status', text: 'Device version, whether the pattern is up to date, and the seed that made it.' },
  step_num: { title: 'Step', text: 'The step playing now (counts from 0).' },
  start_name: { title: 'Start State', text: 'Name of the state the pattern starts on.' },
  rules_view: {
    title: 'Rules',
    text: 'Make a drum more or less likely on chosen steps. Add a rule, pick its drum with the arrows, choose Every (every 4 from 1...) or click Steps, and drag Strength: left = never, the tick = no change, right = up to 16 times as likely. The pattern rings the rule\'s steps; click a step there to add or remove it, or click another drum\'s row to move the rule.',
  },
  rule_entry: {
    title: 'Step Weight Rule',
    text: 'Type a rule and press Return. It makes a drum more or less likely on chosen steps. Examples: Snare step % 4 == 2 x3 (snare on steps 2, 6, 10...), Kick step in [4 8] x0 (no kick on steps 4 and 8).',
  },
  rules_menu: { title: 'Rules', text: 'Your step-weight rules. Pick one here, then press Remove Rule to delete it.' },
  'cell_*': { title: 'Transition', text: 'Chance of going from this row\'s drum to this column\'s drum on the next step. Rows are scaled to add up to 1 when the pattern is built.' },
  'name_*': { title: 'State Name', text: 'Name of this drum state. Rules use this name.' },
  'note_*': { title: 'MIDI Note', text: 'MIDI note this state plays. 36 = C1 (Kick on most Drum Racks). -1 = silent.' },
  'rest_*': { title: 'Rest', text: 'Make this state a rest (plays nothing). Only one state can be the rest. Density scales it.' },
  'sum_*': { title: 'Row Sum', text: 'Total of this row. Press Normalize to make every row add up to 1.' },
  'lane_*': { title: 'Pattern', text: 'Where this drum plays: x = hit, r = hit with extra roll hits, . = another drum or silence. Long patterns show their first 32 steps.' },
  'col_name_*': { title: 'Next drum', text: 'Column = the drum that plays on the next step.' },
  'roll_name_*': { title: 'Roll dial', text: 'The drum this roll dial belongs to.' },
};
