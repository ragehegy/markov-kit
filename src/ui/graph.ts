import { selectEffective, type AppState, type Store } from '../store';
import { fmt, h, s } from './dom';

const SIZE = 520;
const CENTER = SIZE / 2;
const RING = 190;
const NODE_R = 24;
const CURVE = 0.12; // control-point offset as fraction of edge length
const LABEL_T = 0.3; // label position along edge, near the source node
const HIDE_BELOW = 0.02;

type Pt = { x: number; y: number };

/** GRAPH panel: nodes on a circle, directed edges + self loops, click a number to edit. */
export function createGraphPanel(root: HTMLElement, store: Store) {
  const svg = s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'graph' }) as SVGSVGElement;
  const hide = h('input', { type: 'checkbox' });
  const showEff = h('input', { type: 'checkbox' });
  const wrap = h('div', { class: 'graph-wrap' }, svg);
  root.append(
    h('h2', {}, 'Graph'),
    h(
      'div',
      { class: 'graph-opts' },
      h('label', {}, hide, ` hide edges < ${HIDE_BELOW}`),
      h('label', {}, showEff, ' show effective (read-only)'),
    ),
    wrap,
    h('p', { class: 'hint' }, 'Click an edge number to edit its base weight. Hover a node to isolate its edges.'),
  );

  const rerender = () => render(store.getState());
  hide.addEventListener('change', rerender);
  showEff.addEventListener('change', rerender);

  // Hover a node: highlight its in/out edges, dim the rest (readability at 8+ states).
  svg.addEventListener('mouseover', (e) => {
    const node = (e.target as Element).closest<SVGGElement>('g.node');
    svg.classList.toggle('focusing', !!node);
    svg.querySelectorAll<SVGElement>('[data-from]').forEach((el) => {
      const hot = !!node && (el.dataset.from === node.dataset.i || el.dataset.to === node.dataset.i);
      el.classList.toggle('hot', hot);
    });
  });

  svg.addEventListener('click', (e) => {
    const label = (e.target as Element).closest<SVGGElement>('g.edge-label');
    if (!label || showEff.checked) return;
    openEditor(wrap, label, store, Number(label.dataset.from), Number(label.dataset.to));
  });

  function render(st: AppState) {
    const n = st.states.length;
    const pos: Pt[] = st.states.map((_, i) => {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2;
      return { x: CENTER + RING * Math.cos(a), y: CENTER + RING * Math.sin(a) };
    });
    const values = showEff.checked ? selectEffective(st) : st.matrix;
    const edges: SVGElement[] = [];
    const labels: SVGElement[] = [];
    values.forEach((row, i) =>
      row.forEach((v, j) => {
        if (hide.checked && v < HIDE_BELOW) return;
        const geo = i === j ? selfLoop(pos[i]) : arc(pos[i], pos[j]);
        edges.push(
          s('path', {
            d: geo.d,
            class: v <= 0 ? 'edge zero' : 'edge',
            'stroke-width': 0.6 + 3 * Math.min(1, v),
            stroke: st.states[i].color,
            'marker-end': 'url(#arrow)',
            'data-from': i,
            'data-to': j,
          }),
        );
        labels.push(edgeLabel(geo.label, fmt(v), i, j));
      }),
    );
    const nodes = st.states.map((def, i) =>
      s(
        'g',
        { class: 'node', 'data-i': i },
        s('circle', { cx: pos[i].x, cy: pos[i].y, r: NODE_R, fill: def.color }),
        s('text', { x: pos[i].x, y: pos[i].y + 4, 'text-anchor': 'middle' }, def.name.slice(0, 8)),
      ),
    );
    svg.replaceChildren(defs(), ...edges, ...nodes, ...labels);
  }
  return render;
}

function defs(): SVGElement {
  return s(
    'defs',
    {},
    s(
      'marker',
      { id: 'arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' },
      s('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#555' }),
    ),
  );
}

function arc(a: Pt, b: Pt): { d: string; label: Pt } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  // Perpendicular flips with direction, so i->j and j->i curve to opposite sides.
  const c = { x: (a.x + b.x) / 2 - uy * len * CURVE, y: (a.y + b.y) / 2 + ux * len * CURVE };
  const p0 = { x: a.x + ux * NODE_R, y: a.y + uy * NODE_R };
  const p2 = { x: b.x - ux * (NODE_R + 2), y: b.y - uy * (NODE_R + 2) };
  const t = LABEL_T;
  const q = (k: 'x' | 'y') => (1 - t) ** 2 * p0[k] + 2 * (1 - t) * t * c[k] + t ** 2 * p2[k];
  return { d: `M${p0.x},${p0.y} Q${c.x},${c.y} ${p2.x},${p2.y}`, label: { x: q('x'), y: q('y') } };
}

function selfLoop(p: Pt): { d: string; label: Pt } {
  // Loop sits outside the ring, pointing away from center.
  const a = Math.atan2(p.y - CENTER, p.x - CENTER);
  const spread = 0.45;
  const at = (ang: number, r: number) => ({ x: p.x + r * Math.cos(ang), y: p.y + r * Math.sin(ang) });
  const s0 = at(a - spread, NODE_R);
  const e0 = at(a + spread, NODE_R + 2);
  const c1 = at(a - spread, NODE_R + 38);
  const c2 = at(a + spread, NODE_R + 38);
  return {
    d: `M${s0.x},${s0.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${e0.x},${e0.y}`,
    label: at(a, NODE_R + 40),
  };
}

function edgeLabel(p: Pt, text: string, from: number, to: number): SVGElement {
  const w = 30;
  const hgt = 14;
  const g = s(
    'g',
    { class: 'edge-label', 'data-from': from, 'data-to': to },
    s('rect', { x: p.x - w / 2, y: p.y - hgt / 2, width: w, height: hgt, rx: 3 }),
    s('text', { x: p.x, y: p.y + 4, 'text-anchor': 'middle' }, text),
  );
  return g;
}

function openEditor(wrap: HTMLElement, label: SVGGElement, store: Store, from: number, to: number) {
  wrap.querySelector('.edge-editor')?.remove();
  const box = label.getBoundingClientRect();
  const base = wrap.getBoundingClientRect();
  const input = h('input', {
    type: 'number',
    min: 0,
    step: 0.01,
    class: 'edge-editor',
    style: `left:${box.left - base.left - 8}px;top:${box.top - base.top - 4}px`,
  });
  input.value = fmt(store.getState().matrix[from][to]);
  let done = false;
  const commit = (save: boolean) => {
    if (done) return;
    done = true;
    const v = input.valueAsNumber;
    input.remove();
    if (save && Number.isFinite(v) && v >= 0) store.dispatch({ type: 'setCell', from, to, value: v });
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit(true);
    if (e.key === 'Escape') commit(false);
  });
  input.addEventListener('blur', () => commit(true));
  wrap.append(input);
  input.focus();
  input.select();
}
