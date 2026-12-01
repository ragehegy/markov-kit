import { rowSum } from '../engine/matrix';
import { selectEffective, type AppState, type Store } from '../store';
import { fmt, h, setValue } from './dom';

const SUM_TOLERANCE = 0.005;

/** MATRIX panel: NxN base weights, row sums, normalize. Effective shown muted when macros are active. */
export function createMatrixPanel(root: HTMLElement, store: Store) {
  const table = h('table', { class: 'matrix' });
  const normAll = h('button', { type: 'button' }, 'Normalize all');
  normAll.addEventListener('click', () => store.dispatch({ type: 'normalizeAll' }));
  root.append(
    h('h2', {}, 'Matrix ', h('small', {}, 'rows = from, columns = to')),
    table,
    h('div', { class: 'row-actions' }, normAll),
  );

  let structure = '';
  return (st: AppState) => {
    const n = st.states.length;
    if (String(n) !== structure) {
      structure = String(n);
      table.replaceChildren(header(n), ...st.states.map((_, i) => bodyRow(i, n, store)));
    }
    const macros = st.params.density !== 0 || st.params.stickiness !== 0;
    const eff = selectEffective(st);
    const head = table.rows[0];
    st.states.forEach((def, j) => {
      head.cells[j + 1].textContent = def.name;
      head.cells[j + 1].style.borderBottom = `3px solid ${def.color}`;
    });
    st.matrix.forEach((row, i) => {
      const tr = table.rows[i + 1];
      tr.cells[0].textContent = st.states[i].name;
      tr.cells[0].style.borderLeft = `4px solid ${st.states[i].color}`;
      row.forEach((v, j) => {
        const cell = tr.cells[j + 1];
        setValue(cell.querySelector('input')!, fmt(v));
        cell.querySelector('.eff')!.textContent = macros ? fmt(eff[i][j]) : '';
      });
      const sum = rowSum(row);
      const sumCell = tr.cells[n + 1];
      sumCell.textContent = fmt(sum);
      sumCell.classList.toggle('bad', Math.abs(sum - 1) > SUM_TOLERANCE);
    });
  };
}

function header(n: number): HTMLTableRowElement {
  const cells = Array.from({ length: n }, () => h('th', {}));
  return h('tr', {}, h('th', {}, 'from \\ to'), ...cells, h('th', {}, 'Σ'), h('th', {}));
}

function bodyRow(i: number, n: number, store: Store): HTMLTableRowElement {
  const cells = Array.from({ length: n }, (_, j) => {
    const input = h('input', { type: 'number', min: 0, step: 0.01, title: `weight row ${i + 1} → col ${j + 1}` });
    // Live update, no forced normalize while typing. Invalid text is ignored.
    input.addEventListener('input', () => {
      const v = input.valueAsNumber;
      if (Number.isFinite(v) && v >= 0) store.dispatch({ type: 'setCell', from: i, to: j, value: v });
    });
    input.addEventListener('blur', () => {
      input.value = fmt(store.getState().matrix[i][j]);
    });
    return h('td', {}, input, h('div', { class: 'eff', title: 'effective (after macros)' }));
  });
  const norm = h('button', { type: 'button' }, 'norm');
  norm.addEventListener('click', () => store.dispatch({ type: 'normalizeRow', index: i }));
  return h('tr', {}, h('th', {}), ...cells, h('td', { class: 'sum' }), h('td', {}, norm));
}
