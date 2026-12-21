export interface Box { x: number; y: number; w: number; h: number }

/**
 * Findet das Motiv in RGBA-Pixeln.
 * 'alpha': alles nicht Transparente (nach der Freistellung).
 * 'corner': alles, was sich deutlich von der Hintergrundfarbe der Ecken unterscheidet (Fallback ohne Modell).
 * Einzelne Störpixel werden ignoriert (Zeilen/Spalten brauchen mehrere Treffer).
 */
export function subjectBox(px: Uint8ClampedArray, w: number, h: number, mode: 'alpha' | 'corner'): Box | undefined {
  let bg: number[] = [0, 0, 0]
  if (mode === 'corner') {
    const c = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4]
    bg = [0, 1, 2].map((k) => c.reduce((s, o) => s + px[o + k], 0) / 4)
  }
  const fg = (i: number) => px[i + 3] > 16 && (mode === 'alpha' || Math.hypot(px[i] - bg[0], px[i + 1] - bg[1], px[i + 2] - bg[2]) > 48)
  const rows = new Uint32Array(h), cols = new Uint32Array(w)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fg((y * w + x) * 4)) { rows[y]++; cols[x]++ }
  const minR = Math.max(2, Math.round(w * 0.004)), minC = Math.max(2, Math.round(h * 0.004))
  const ys = [...rows].flatMap((n, y) => (n >= minR ? [y] : [])), xs = [...cols].flatMap((n, x) => (n >= minC ? [x] : []))
  if (!ys.length || !xs.length) return undefined
  const box = { x: xs[0], y: ys[0], w: xs[xs.length - 1] - xs[0] + 1, h: ys[ys.length - 1] - ys[0] + 1 }
  // Im Fallback: füllt das „Motiv“ fast das ganze Bild, gab es keinen klaren Hintergrund.
  if (mode === 'corner' && box.w * box.h > 0.97 * w * h) return undefined
  return box
}

/** Quadrat um die Box mit Rand (Anteil der längeren Seite), darf über das Bild hinausragen (wird transparent/neutral aufgefüllt). */
export function squareAround(b: Box, pad = 0.07): Box {
  const side = Math.round(Math.max(b.w, b.h) * (1 + 2 * pad))
  return { x: Math.round(b.x + b.w / 2 - side / 2), y: Math.round(b.y + b.h / 2 - side / 2), w: side, h: side }
}

/** Grobe Bereichs-Erkennung aus Motivgröße und Form: sehr klein = Schmuck, breit und mittelgroß = Schuhe, sonst Kleidung. */
export function guessArea(b: Box, W: number, H: number): 'Kleidung' | 'Schuhe' | 'Schmuck' {
  const cover = (b.w * b.h) / (W * H), aspect = b.w / b.h
  if (cover < 0.08) return 'Schmuck'
  if (aspect > 1.25 && cover < 0.45) return 'Schuhe'
  return 'Kleidung'
}
