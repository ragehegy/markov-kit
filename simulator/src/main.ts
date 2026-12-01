import './style.css';
import { DEFAULT_PROJECT } from './defaults';
import { validateProject } from './engine/project';
import { createStore, initialState, toProject, type AppState } from './store';
import { h } from './ui/dom';
import { createStatesPanel } from './ui/states';
import { createGraphPanel } from './ui/graph';
import { createMatrixPanel } from './ui/matrix';
import { createControlsPanel } from './ui/controls';
import { createOutputPanel } from './ui/output';
import { createSlicePanel } from './ui/slice';

const STORAGE_KEY = 'markov-sim/project/v1';

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROJECT;
    const r = validateProject(raw);
    if (r.ok) return r.project;
    console.warn(`Ignoring saved project: ${r.error}`);
  } catch (e) {
    console.warn('Could not read saved project', e);
  }
  return DEFAULT_PROJECT;
}

function save(st: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toProject(st)));
  } catch (e) {
    console.warn('Could not save project', e);
  }
}

const store = createStore(initialState(loadSaved()));
const panel = (cls: string) => h('section', { class: `panel ${cls}` });
const p = {
  states: panel('p-states'),
  graph: panel('p-graph'),
  matrix: panel('p-matrix'),
  controls: panel('p-controls'),
  output: panel('p-output'),
  slice: panel('p-slice'),
};

const reset = h('button', { type: 'button', title: 'Discard edits and restore default project' }, 'Reset to defaults');
reset.addEventListener('click', () => {
  if (confirm('Reset to the default project? Current edits are lost.'))
    store.dispatch({ type: 'loadProject', project: DEFAULT_PROJECT });
});

document.querySelector('#app')!.append(
  h('header', {}, h('h1', {}, 'Markov Pattern Simulator'), reset),
  h('div', { class: 'top' }, p.states, p.graph),
  p.matrix,
  p.controls,
  p.output,
  p.slice,
);

const renders = [
  createStatesPanel(p.states, store),
  createGraphPanel(p.graph, store),
  createMatrixPanel(p.matrix, store),
  createControlsPanel(p.controls, store),
  createOutputPanel(p.output, store),
  createSlicePanel(p.slice, store),
];

const renderAll = (st: AppState) => renders.forEach((r) => r(st));
store.subscribe(renderAll);
store.subscribe(save);
renderAll(store.getState());
