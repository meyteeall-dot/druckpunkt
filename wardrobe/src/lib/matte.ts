/** Räumt die Freistell-Maske (RGBA) auf: weiche Kanten schärfen, Fusseln entfernen, 1 px Saum abtragen. Verändert `px` direkt. */
export function refineAlpha(px: Uint8ClampedArray, w: number, h: number) {
  const n = w * h, solid = new Uint8Array(n)
  for (let i = 0; i < n; i++) { // Halbtransparentes hart ziehen: <40 weg, >215 voll
    const a = px[i * 4 + 3]; const v = a < 40 ? 0 : a > 215 ? 255 : Math.round(((a - 40) / 175) * 255); px[i * 4 + 3] = v; solid[i] = v > 128 ? 1 : 0
  }
  // Zusammenhängende Flächen: nur die große(n) behalten (kleine Inseln sind Fusseln aus dem Hintergrund).
  const lab = new Int32Array(n), sizes: number[] = [0], stack = new Int32Array(n)
  for (let s = 0; s < n; s++) {
    if (!solid[s] || lab[s]) continue
    const id = sizes.length; let sp = 0, cnt = 0; stack[sp++] = s; lab[s] = id
    while (sp) {
      const p = stack[--sp]; cnt++; const x = p % w, y = (p / w) | 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const q = ny * w + nx; if (solid[q] && !lab[q]) { lab[q] = id; stack[sp++] = q }
      }
    }
    sizes.push(cnt)
  }
  const big = Math.max(0, ...sizes), keep = sizes.map((c) => c >= big * 0.12) // zweite Hälfte eines Paares (z. B. Schuhe) bleibt
  for (let i = 0; i < n; i++) if (!keep[lab[i]] && lab[i] !== 0) px[i * 4 + 3] = 0; else if (lab[i] === 0 && px[i * 4 + 3] < 128) px[i * 4 + 3] = 0
  // 1 px erodieren: entfernt den hellen Saum aus dem alten Hintergrund
  const a0 = new Uint8Array(n); for (let i = 0; i < n; i++) a0[i] = px[i * 4 + 3]
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!a0[i]) continue
    const m = Math.min(a0[i - 1], a0[i + 1], a0[i - w], a0[i + w]); if (m < a0[i]) px[i * 4 + 3] = (a0[i] + m) >> 1
  }
}
