import { state, type Kind, type Tool } from '../core/state';

/** Werkzeugleiste unten + Objektauswahl (nur sichtbar, solange "Spawnen" aktiv ist). */
export function bindToolbar() {
  const tools = [...document.querySelectorAll<HTMLButtonElement>('.tool')];
  const chips = [...document.querySelectorAll<HTMLButtonElement>('#chips .chip')];
  const chipRow = document.getElementById('chips')!;
  const portalRow = document.getElementById('portal-chips')!;
  const ceil = [...portalRow.querySelectorAll<HTMLButtonElement>('.chip')];

  const render = () => {
    tools.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === state.tool)));
    chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === state.spawnKind)));
    ceil.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ceiling === String(state.ceiling))));
    const show = (row: HTMLElement, on: boolean) => { row.classList.toggle('off', !on); row.inert = !on; };
    show(chipRow, state.tool === 'spawn');
    show(portalRow, state.tool === 'blue' || state.tool === 'orange');
  };

  tools.forEach((b) => b.addEventListener('click', () => { state.tool = b.dataset.tool as Tool; render(); }));
  chips.forEach((b) => b.addEventListener('click', () => { state.spawnKind = b.dataset.kind as Kind; render(); }));
  ceil.forEach((b) => b.addEventListener('click', () => { state.ceiling = b.dataset.ceiling === 'true'; render(); }));
  // Taste C: Deckenmodus umschalten (auch für Rechtsklick-Portale am PC).
  addEventListener('keydown', (e) => {
    if (e.key !== 'c' && e.key !== 'C') return;
    state.ceiling = !state.ceiling;
    render();
  });
  render();
}
