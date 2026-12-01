import type { AppState, Store } from '../store';
import { LIMITS } from '../engine/types';
import { h, setValue } from './dom';

/** STATES panel: add, remove, rename, recolor, mark Rest. Maps to pad slots 1..16. */
export function createStatesPanel(root: HTMLElement, store: Store) {
  const list = h('div', { class: 'state-list' });
  const add = h('button', { type: 'button' }, '+ add state');
  add.addEventListener('click', () => store.dispatch({ type: 'addState' }));
  root.append(h('h2', {}, 'States'), list, add);

  let structure = '';
  return (st: AppState) => {
    const key = st.states.map((x) => x.id).join(',');
    if (key !== structure) {
      structure = key;
      list.replaceChildren(...st.states.map((_, i) => row(i, store)));
    }
    st.states.forEach((def, i) => {
      const r = list.children[i] as HTMLElement;
      setValue(r.querySelector<HTMLInputElement>('.color')!, def.color);
      setValue(r.querySelector<HTMLInputElement>('.name')!, def.name);
      r.querySelector<HTMLInputElement>('.rest')!.checked = def.isRest;
      r.querySelector<HTMLButtonElement>('.remove')!.disabled = st.states.length <= LIMITS.minStates;
    });
    add.disabled = st.states.length >= LIMITS.maxStates;
  };
}

function row(i: number, store: Store): HTMLElement {
  const color = h('input', { type: 'color', class: 'color', title: 'Color' });
  const name = h('input', { type: 'text', class: 'name', maxlength: 24, title: 'Name (must be unique)' });
  const rest = h('input', { type: 'checkbox', class: 'rest' });
  const remove = h('button', { type: 'button', class: 'remove', title: 'Remove state' }, 'x');

  color.addEventListener('input', () => store.dispatch({ type: 'recolorState', index: i, color: color.value }));
  name.addEventListener('change', () => {
    store.dispatch({ type: 'renameState', index: i, name: name.value });
    // Rejected (empty / duplicate): show the kept name again.
    name.value = store.getState().states[i].name;
  });
  rest.addEventListener('change', () => store.dispatch({ type: 'setRest', index: i }));
  remove.addEventListener('click', () => store.dispatch({ type: 'removeState', index: i }));

  return h('div', { class: 'state-row' }, color, name, h('label', {}, rest, ' rest'), remove);
}
