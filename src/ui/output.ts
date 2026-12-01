import type { AppState, Store } from '../store';
import { h } from './dom';

const PER_ROW = 16;
const BEAT = 4;

/** OUTPUT strip: one cell per step, 16 per row, beat markers, draggable slice window. */
export function createOutputPanel(root: HTMLElement, store: Store) {
  const grid = h('div', { class: 'strip' });
  root.append(
    h('h2', {}, 'Output ', h('small', {}, 'drag the highlighted window to move the slice')),
    grid,
  );

  let grab: number | null = null;
  const indexAt = (e: PointerEvent): number | null => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.cell');
    return el && grid.contains(el) ? Number(el.dataset.i) : null;
  };
  const inWindow = (i: number, st: AppState) => {
    const n = st.sequence.length;
    return ((i - st.slice.start) % n + n) % n < st.slice.length;
  };

  grid.addEventListener('pointerdown', (e) => {
    const i = indexAt(e);
    if (i === null) return;
    const st = store.getState();
    const n = st.sequence.length;
    // Grab inside the window keeps the offset; outside jumps the window there.
    grab = inWindow(i, st) ? ((i - st.slice.start) % n + n) % n : 0;
    if (grab === 0 && !inWindow(i, st)) store.dispatch({ type: 'setSlice', start: i });
    grid.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grid.addEventListener('pointermove', (e) => {
    if (grab === null) return;
    const i = indexAt(e);
    if (i === null) return;
    const st = store.getState();
    const n = st.sequence.length;
    const start = st.slice.wrap ? (((i - grab) % n) + n) % n : i - grab;
    store.dispatch({ type: 'setSlice', start });
  });
  const release = () => (grab = null);
  grid.addEventListener('pointerup', release);
  grid.addEventListener('pointercancel', release);

  let seqRef: AppState['sequence'] | null = null;
  let labelKey = '';
  return (st: AppState) => {
    const key = st.states.map((x) => x.name + x.color).join(',');
    if (st.sequence !== seqRef || key !== labelKey) {
      seqRef = st.sequence;
      labelKey = key;
      grid.replaceChildren(
        ...st.sequence.map((si, i) => {
          const def = st.states[si];
          return h(
            'div',
            {
              class: `cell${i % BEAT === 0 ? ' beat' : ''}${def.isRest ? ' rest' : ''}`,
              'data-i': i,
              title: `step ${i}: ${def.name}`,
              style: def.isRest ? undefined : `background:${def.color}`,
            },
            def.isRest ? '.' : def.name.slice(0, 2),
          );
        }),
      );
      grid.style.gridTemplateColumns = `repeat(${PER_ROW}, 1fr)`;
    }
    Array.from(grid.children).forEach((c, i) => {
      const on = inWindow(i, st);
      c.classList.toggle('in-slice', on);
      c.classList.toggle('slice-start', i === st.slice.start);
    });
  };
}
