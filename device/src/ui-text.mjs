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
  States: { shortName: 'Drums', title: 'Notes', text: 'How many notes (2 to 8), for automation and MIDI mapping. The Map tab shows the count.' },
  Start: { shortName: 'Start', title: 'Start', text: 'Which note plays on step 1.' },
  Rate: { shortName: 'Rate', title: 'Rate', text: 'Length of one step: 1/4, 1/8, 1/16 or 1/32 note. Follows Live\'s tempo.' },
  Velocity: { shortName: 'Velocity', title: 'Velocity', text: 'How hard each main hit plays (1 to 127). Applies instantly.' },
  Gate: { shortName: 'Length', title: 'Length', text: 'Note length as a share of the step. Applies instantly.' },
  Normalize: { shortName: 'Normalize', title: 'Normalize', text: 'Make each row add up to 100 %, keeping its proportions.' },
  'Follow Rack': { shortName: 'Follow Rack', title: 'Follow Rack', text: 'On: each note takes its pitch from the Drum Rack after this device, matched by pad name (Kick to the kick pad, and so on). Notes that find no pad keep their pitch. Off: notes stay where you set them.' },
  Reset: { shortName: 'Reset', title: 'Reset', text: 'Back to the factory state: default notes, chances and knobs, no rules.' },
  Density: { shortName: 'Busy', title: 'Busy', text: 'Less or more silence. Works on the note marked Rest. The chance table itself is not changed.' },
  Stickiness: { shortName: 'Repeats', title: 'Repeats (Stickiness)', text: 'Right: notes tend to repeat. Left: notes change more often. The chance table itself is not changed.' },
  'Roll Count': { shortName: 'Hits', title: 'Roll Hits', text: 'How many extra hits a roll adds (1 to 4).' },
  'Roll Offset': { shortName: 'Where', title: 'Roll Where', text: 'Where in the step the roll starts. 0.5 means halfway through the step.' },
  'Roll Velocity': { shortName: 'Volume', title: 'Roll Volume', text: 'How loud the roll is, compared with the main hit.' },
  'Remove Rule': { shortName: 'Remove Rule', title: 'Remove Rule', text: 'Delete the selected rule.' },
  'Clear Rules': { shortName: 'Clear Rules', title: 'Clear all rules', text: 'Delete all rules.' },
  Clip: { shortName: 'Clip', title: 'Clip', text: 'Off: the device plays the pattern. On: the device is silent and the clip plays it. Press Write once to start; from then on every change goes into the clip. Turning Clip off leaves the notes in the clip.' },
  Write: { shortName: 'Write', title: 'Write', text: 'Put the pattern into the selected clip (or a new one in an empty slot) and keep that clip up to date. Your own notes stay: only notes this device wrote are changed or removed. Orange outline: press Write to start, or to move to the clip you selected.' },
  Pattern: { shortName: 'Pattern', title: 'Pattern', text: 'Show or hide the pattern view next to the controls.' },
  Edit: { shortName: 'Edit', title: 'Edit', text: 'Show or hide the editor: chance, rules and map.' },
  'Chance Mode': { shortName: 'Mode', title: 'Size / Edge', text: 'How dragging works. Click to switch. Size (orange): drag a segment, the row rebalances. Edge (blue): drag the border between two neighbours; only those two change.' },
  Page: { shortName: 'Page', title: 'Editor page', text: 'Chance: what plays next. Rules: favour or block a note on chosen steps. Map: names, notes, rolls, rest and start.' },
};

for (let i = 1; i <= 8; i += 1) {
  CONTROLS[`Roll ${i}`] = {
    shortName: `Roll ${i}`,
    title: `Roll ${i}`,
    text: `Roll chance for note ${i}, in %: how often it is followed by a quick roll, like a drag or flam. 0 = never, 100 = every time.`,
  };
}

/** Other UI objects, keyed by Scripting Name. A trailing * matches a numbered family (cell_0_0 ...). */
export const OBJECTS = {
  chance_copy: { title: 'Copy', text: 'Copy the whole chance table, to paste into another Seed Runner in this Live Set.' },
  chance_paste: { title: 'Paste', text: 'Replace this chance table with the one you copied. Both devices need the same number of notes.' },
  map_view: { title: 'Map', text: 'One row per note. Type: click to switch between Normal, Rest (plays nothing; one note at most) and Start (the note on step 1; always one). The x removes the note, with its chances, roll and rules. Rest and the last two notes have no x.' },
  note_count: { title: 'Notes', text: 'How many notes (2 to 8). Changes apply right away. Added notes get an equal share of every row; lowering the count drops the last note. To remove any other note, click the x in its row.' },
  rule_n: { title: 'Every', text: 'Drag, or click and type a number, then press Enter.' },
  rule_k: { title: 'from', text: 'Drag, or click and type a number, then press Enter.' },
  chance_view: { title: 'Plays after', text: 'One bar per note: how likely each plays next. Drag a coloured segment to change it (Size or Edge mode). Click a row to read its numbers below.' },
  version_label: { title: 'Version', text: 'Seed Runner version.' },
  pattern_view: { title: 'Pattern', text: 'The pattern: one row per note, one cell per step. Coloured = the note plays; a notch = it rolls; the bright column is the step playing now. Dimmed while edits wait for Apply. Long patterns show 32 steps at a time. On the Rules page, rings mark the selected rule\'s steps: click a step to add or remove it.' },
  status: { title: 'Status', text: 'Device version, whether the pattern is up to date, and the seed that made it.' },
  step_num: { title: 'Step', text: 'The step playing now (counts from 0).' },
  start_name: { title: 'Start', text: 'The note on step 1.' },
  rules_view: {
    title: 'Rules',
    text: 'Make a note more or less likely on chosen steps. Add a rule, pick its note with the arrows, choose Every (every 4 from 1...) or click Steps, and drag Strength: left = never, the tick = no change, right = up to 16 times as likely. The pattern rings the rule\'s steps; click a step there to add or remove it, or click another note\'s row to move the rule.',
  },
  rule_entry: {
    title: 'Rule',
    text: 'Type a rule and press Return. It makes a note more or less likely on chosen steps. Examples: Snare step % 4 == 2 x3 (snare on steps 2, 6, 10...), Kick step in [4 8] x0 (no kick on steps 4 and 8).',
  },
  rules_menu: { title: 'Rules', text: 'Your rules. Pick one here, then press Remove Rule to delete it.' },
  'cell_*': { title: 'Chance', text: 'How likely this column\'s note plays after this row\'s. Rows are scaled to add up to 1 when the pattern is built.' },
  'name_*': { title: 'Name', text: 'The note\'s name. Click it to type a new one. Rules use it.' },
  'note_*': { title: 'Note', text: 'The MIDI note it plays (36 = C1). -1 = silent. Dim: with Follow Rack on, no pad matched this name, so the note keeps its pitch.' },
  'sum_*': { title: 'Row Sum', text: 'Total of this row. Press Normalize to make every row add up to 1.' },
  'lane_*': { title: 'Pattern', text: 'Where this note plays: x = hit, r = hit with a roll, . = another note or silence. Long patterns show their first 32 steps.' },
  'col_name_*': { title: 'Plays next', text: 'Column = the note that plays on the next step.' },
};
