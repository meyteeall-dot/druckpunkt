import { state, type Kind, type Tool } from '../core/state';

/** Werkzeugleiste unten + Objektauswahl (nur sichtbar, solange "Spawnen" aktiv ist). */
export function bindToolbar() {
  const tools = [...document.querySelectorAll<HTMLButtonElement>('.tool')];
  const chips = [...document.querySelectorAll<HTMLButtonElement>('#chips .chip')];
  const chipRow = document.getElementById('chips')!;

  const render = () => {
    tools.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === state.tool)));
    chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === state.spawnKind)));
    chipRow.classList.toggle('off', state.tool !== 'spawn');
    chipRow.inert = state.tool !== 'spawn';
  };

  tools.forEach((b) => b.addEventListener('click', () => { state.tool = b.dataset.tool as Tool; render(); }));
  chips.forEach((b) => b.addEventListener('click', () => { state.spawnKind = b.dataset.kind as Kind; render(); }));
  render();
}
