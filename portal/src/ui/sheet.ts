import { state } from '../core/state';

type Key = keyof typeof state;
const de = (v: number, d: number) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const FMT: Record<string, (v: number) => string> = {
  g: (v) => `${de(v, 2)} m/s²`,
  x: (v) => `${de(v, 2)}×`,
  n: (v) => String(v),
};

/**
 * Einstellungs-Sheet. Jedes Bedienelement trägt `data-key` = Feld in `state`:
 * Schalter (role=switch) → boolean, Regler (input range) → Zahl, Segmente (.seg) → Text.
 * Nach jeder Änderung wird `onChange(key)` gerufen; main.ts setzt den Wert in Physik/Grafik um.
 */
export function bindSheet(onChange: (key: Key) => void) {
  const sheet = document.getElementById('sheet')!;
  const btn = document.getElementById('btn-settings')!;
  const switches = [...sheet.querySelectorAll<HTMLButtonElement>('.sw[data-key]')];
  const ranges = [...sheet.querySelectorAll<HTMLInputElement>('input[type=range][data-key]')];
  const segs = [...sheet.querySelectorAll<HTMLElement>('.seg[data-key]')].filter((s) => s.dataset.key! in state);
  const S = state as unknown as Record<string, unknown>;

  const render = () => {
    switches.forEach((b) => b.setAttribute('aria-checked', String(S[b.dataset.key!])));
    ranges.forEach((r) => {
      const v = S[r.dataset.key!] as number;
      r.value = String(v);
      r.style.setProperty('--fill', `${((v - +r.min) / (+r.max - +r.min)) * 100}%`);
      (r.nextElementSibling as HTMLOutputElement).value = FMT[r.dataset.fmt!](v);
    });
    segs.forEach((s) => s.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.v === S[s.dataset.key!]))));
  };
  const set = (key: string, v: unknown) => { S[key] = v; render(); onChange(key as Key); };

  switches.forEach((b) => b.addEventListener('click', () => set(b.dataset.key!, !S[b.dataset.key!])));
  ranges.forEach((r) => r.addEventListener('input', () => set(r.dataset.key!, +r.value)));
  segs.forEach((s) => s.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
    b.addEventListener('click', () => set(s.dataset.key!, b.dataset.v))));

  const toggle = (open = !sheet.classList.contains('open')) => {
    sheet.classList.toggle('open', open);
    sheet.inert = !open;
    document.body.classList.toggle('sheet-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-pressed', String(open));
  };
  btn.addEventListener('click', () => toggle());
  document.getElementById('sheet-close')!.addEventListener('click', () => toggle(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });

  render();
  return { render, close: () => toggle(false) };
}
