// Text the device shows to users, applied to the patch by `npm run build:device`.
// Live shows `title` + `text` in its Info View when the mouse is over a control.
// Keep it in plain words: the reader is a musician, not a programmer.

/** live.* controls, keyed by Long Name. shortName is what Live shows on Push and in lists. */
export const CONTROLS = {
  Steps: { shortName: 'Steps', title: 'Steps', text: 'Length of the pattern in steps. The pattern loops after this many steps.' },
  Seed: { shortName: 'Seed', title: 'Seed', text: 'The number the pattern is built from. Same seed and settings, same pattern, every time.' },
  'New Seed': { shortName: 'New Pattern', title: 'New pattern', text: 'Build a new random pattern (picks a new seed).' },
  Regenerate: { shortName: 'Apply', title: 'Apply changes', text: 'Rebuild the pattern with your latest edits. Not needed when Auto apply is on.' },
  Seeded: { shortName: 'Lock', title: 'Lock pattern', text: 'On: the pattern repeats exactly. Off: a new random pattern every loop (its seed shows in the status line, so you can keep one you like).' },
  'Auto Regen': { shortName: 'Auto Apply', title: 'Auto apply', text: 'On: every edit rebuilds the pattern right away. Off: edits wait until you press Apply changes.' },
  States: { shortName: 'Drums', title: 'Drums (number of states)', text: 'How many drum states the chain uses (2 to 8). Added states (Tom, Ride, Clap) get an equal share of every row; removing one drops the last state.' },
  Start: { shortName: 'Start', title: 'Start State', text: 'Which state plays on the first step of the pattern.' },
  Rate: { shortName: 'Rate', title: 'Rate', text: 'Length of one step: 1/4, 1/8, 1/16 or 1/32 note. Follows Live\'s tempo.' },
  Velocity: { shortName: 'Velocity', title: 'Velocity', text: 'How hard each main hit plays (1 to 127).' },
  Gate: { shortName: 'Length', title: 'Length (Gate)', text: 'Note length as a share of the step. Short for tight drums, long for sustained sounds.' },
  Normalize: { shortName: 'Even Out', title: 'Even out rows', text: 'Scale every row of the matrix so it adds up to 1. The balance between cells stays the same.' },
  Reset: { shortName: 'Reset', title: 'Reset', text: 'Back to the factory state: default drums, matrix and knobs, no rules.' },
  Density: { shortName: 'Busy', title: 'Busy (Density)', text: 'Left: more rests, a sparser groove. Right: fewer rests, a busier groove. The matrix itself is not changed.' },
  Stickiness: { shortName: 'Repeats', title: 'Repeats (Stickiness)', text: 'Right: drums tend to repeat themselves. Left: drums change more often. The matrix itself is not changed.' },
  'Roll Count': { shortName: 'Hits', title: 'Roll Hits', text: 'How many grace hits follow a rolled note (1 to 4).' },
  'Roll Offset': { shortName: 'Where', title: 'Roll Where', text: 'Where in the step the grace hits start. 0.5 means halfway through the step.' },
  'Roll Velocity': { shortName: 'Volume', title: 'Roll Volume', text: 'How loud grace hits are, as a share of the main hit.' },
  'Remove Rule': { shortName: 'Remove Rule', title: 'Remove Rule', text: 'Delete the rule selected in the menu.' },
  'Clear Rules': { shortName: 'Clear Rules', title: 'Clear all rules', text: 'Delete all step-weight rules.' },
  Page: { shortName: 'Page', title: 'Page', text: 'Choose what the right-hand panel shows: Drums (sounds and the chance table), Rolls (grace notes) or Rules (step weights).' },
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
  status: { title: 'Status', text: 'Device version, whether the pattern is up to date, and the seed that made it.' },
  step_num: { title: 'Step', text: 'The step playing now (counts from 0).' },
  start_name: { title: 'Start State', text: 'Name of the state the pattern starts on.' },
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
