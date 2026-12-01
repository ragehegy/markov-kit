import { stationary } from '../engine/matrix';
import { isStale, selectEffective, type AppState, type Store } from '../store';
import type { Params } from '../engine/types';
import { h, setValue } from './dom';

/** CONTROLS panel: steps, seed (+reseed), start state, density, stickiness, Regenerate, stationary. */
export function createControlsPanel(root: HTMLElement, store: Store) {
  const steps = h('input', { type: 'number', min: 1, max: 512, step: 1, class: 'short' });
  const seed = h('input', { type: 'number', min: 0, max: 4294967295, step: 1 });
  const dice = h('button', { type: 'button', title: 'Random seed and regenerate' }, 'dice');
  const start = h('select', {});
  const density = macro('density', store);
  const stickiness = macro('stickiness', store);
  const regen = h('button', { type: 'button', class: 'primary' }, 'Regenerate');
  const stale = h('span', { class: 'stale' });
  const stat = h('div', { class: 'stationary' });

  const param = (key: keyof Params, value: number | string) => store.dispatch({ type: 'setParam', key, value });
  steps.addEventListener('change', () => param('steps', steps.valueAsNumber));
  seed.addEventListener('change', () => param('seed', seed.valueAsNumber));
  start.addEventListener('change', () => param('startStateId', start.value));
  dice.addEventListener('click', () => {
    // Randomness lives in the UI only; the engine stays deterministic.
    param('seed', Math.floor(Math.random() * 0x100000000));
    store.dispatch({ type: 'regenerate' });
  });
  regen.addEventListener('click', () => store.dispatch({ type: 'regenerate' }));

  root.append(
    h('h2', {}, 'Controls'),
    h(
      'div',
      { class: 'controls' },
      h('label', {}, 'steps ', steps),
      h('label', {}, 'seed ', seed, dice),
      h('label', {}, 'start ', start),
      density.el,
      stickiness.el,
      regen,
      stale,
    ),
    stat,
  );

  let structure = '';
  return (st: AppState) => {
    setValue(steps, String(st.params.steps));
    setValue(seed, String(st.params.seed));
    const key = st.states.map((x) => `${x.id}:${x.name}`).join(',');
    if (key !== structure) {
      structure = key;
      start.replaceChildren(...st.states.map((x) => h('option', { value: x.id }, x.name)));
    }
    start.value = st.params.startStateId;
    density.update(st.params.density, st.states.some((x) => x.isRest));
    stickiness.update(st.params.stickiness, true);
    stale.textContent = isStale(st) ? 'settings changed: press Regenerate' : '';
    const pi = stationary(selectEffective(st));
    stat.replaceChildren(
      h('strong', {}, 'stationary: '),
      ...st.states.map((x, i) =>
        h('span', { class: 'pi', style: `border-left:4px solid ${x.color}` }, `${x.name} ${(pi[i] * 100).toFixed(1)}%`),
      ),
    );
  };
}

function macro(key: 'density' | 'stickiness', store: Store) {
  const range = h('input', { type: 'range', min: -1, max: 1, step: 0.01, title: 'double-click to reset' });
  const out = h('output', { class: 'macro-val' });
  range.addEventListener('input', () => store.dispatch({ type: 'setParam', key, value: range.valueAsNumber }));
  range.addEventListener('dblclick', () => store.dispatch({ type: 'setParam', key, value: 0 }));
  const label = h('label', { class: 'macro' }, `${key} `, range, out);
  return {
    el: label,
    update: (v: number, enabled: boolean) => {
      setValue(range, String(v));
      range.disabled = !enabled;
      out.textContent = v.toFixed(2);
      label.title = enabled ? '' : 'Mark a state as rest to use density';
    },
  };
}
