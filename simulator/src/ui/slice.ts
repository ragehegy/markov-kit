import { toJSON, toLaneText } from '../engine/export';
import { validateProject } from '../engine/project';
import { selectPattern, toProject, type AppState, type Store } from '../store';
import { copyText, flash, h, setValue } from './dom';

/** PATTERN (slice) panel: slice fields, lane grid, copy JSON / lanes / project, load project. */
export function createSlicePanel(root: HTMLElement, store: Store) {
  const length = h('input', { type: 'number', min: 1, max: 512, step: 1, class: 'short' });
  const start = h('input', { type: 'number', min: 0, step: 1, class: 'short' });
  const wrap = h('input', { type: 'checkbox' });
  length.addEventListener('change', () => store.dispatch({ type: 'setSlice', length: length.valueAsNumber }));
  start.addEventListener('change', () => store.dispatch({ type: 'setSlice', start: start.valueAsNumber }));
  wrap.addEventListener('change', () => store.dispatch({ type: 'setSlice', wrap: wrap.checked }));

  const lanes = h('table', { class: 'lanes' });
  const json = h('pre', { class: 'json' });
  const status = h('span', { class: 'status' });

  const btn = (label: string, text: () => string) => {
    const b = h('button', { type: 'button' }, label);
    b.addEventListener('click', async () => flash(status, (await copyText(text())) ? `${label}: copied` : 'Copy failed'));
    return b;
  };
  const patternJSON = () => {
    const st = store.getState();
    return JSON.stringify(toJSON(selectPattern(st), st.states, st.params.seed), null, 2);
  };

  const loadBox = h('textarea', { rows: 4, placeholder: 'Paste project JSON here' });
  const loadBtn = h('button', { type: 'button' }, 'Load project');
  const loadErr = h('div', { class: 'error' });
  loadBtn.addEventListener('click', () => {
    const r = validateProject(loadBox.value);
    if (!r.ok) {
      loadErr.textContent = r.error;
      return;
    }
    loadErr.textContent = '';
    loadBox.value = '';
    store.dispatch({ type: 'loadProject', project: r.project });
    flash(status, 'Project loaded');
  });

  root.append(
    h('h2', {}, 'Pattern (slice)'),
    h(
      'div',
      { class: 'controls' },
      h('label', {}, 'length ', length),
      h('label', {}, 'start ', start),
      h('label', {}, wrap, ' wrap'),
    ),
    lanes,
    h(
      'div',
      { class: 'row-actions' },
      btn('Copy JSON', patternJSON),
      btn('Copy lanes', () => {
        const st = store.getState();
        return toLaneText(selectPattern(st), st.states);
      }),
      btn('Copy project', () => JSON.stringify(toProject(store.getState()), null, 2)),
      status,
    ),
    h('details', {}, h('summary', {}, 'JSON preview'), json),
    h('details', {}, h('summary', {}, 'Load project'), loadBox, h('div', {}, loadBtn), loadErr),
  );

  return (st: AppState) => {
    setValue(length, String(st.slice.length));
    setValue(start, String(st.slice.start));
    start.max = String(Math.max(0, st.sequence.length - 1));
    wrap.checked = st.slice.wrap;
    const p = selectPattern(st);
    lanes.replaceChildren(
      ...st.states
        .map((def, i) => ({ def, i }))
        .filter(({ def }) => !def.isRest)
        .map(({ def, i }) =>
          h(
            'tr',
            {},
            h('th', { style: `border-left:4px solid ${def.color}` }, def.name),
            ...p.steps.map((si, k) =>
              h(
                'td',
                { class: k % 4 === 0 ? 'beat' : undefined, style: si === i ? `background:${def.color}` : undefined },
                si === i ? 'x' : '',
              ),
            ),
          ),
        ),
    );
    json.textContent = patternJSON();
  };
}
