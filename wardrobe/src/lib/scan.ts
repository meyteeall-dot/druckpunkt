/** Auto-Scan: Zustandsmaschine „ruhig + Motiv erkannt → auslösen → erst nach Wechsel wieder scharf“. */
export const STILL_T = 4        // mittlere Helligkeitsänderung zwischen zwei Messungen, darunter gilt das Bild als ruhig
export const STABLE_NEEDED = 8  // aufeinanderfolgende ruhige Messungen (≈1,2 s bei 150 ms)
export const CHANGE_T = 14      // so weit muss sich das Bild vom letzten Foto unterscheiden, damit ein neues Teil zählt
export const AWAY_NEEDED = 3
export const MIN_COVER = 0.08, MAX_COVER = 0.9

export interface ScanState { stable: number; armed: boolean; away: number }
export const initialScan = (): ScanState => ({ stable: 0, armed: true, away: 0 })

/** Mittlere Luma-Abweichung zweier RGBA-Bilder gleicher Größe (0–255). */
export function frameDiff(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let s = 0; const n = a.length / 4
  for (let i = 0; i < a.length; i += 4) s += Math.abs(0.299 * (a[i] - b[i]) + 0.587 * (a[i + 1] - b[i + 1]) + 0.114 * (a[i + 2] - b[i + 2]))
  return s / n
}

export function stepScan(s: ScanState, i: { diff: number; coverage?: number; since: number; minCover?: number }): { state: ScanState; capture: boolean } {
  if (!s.armed) {
    const away = i.since > CHANGE_T ? s.away + 1 : 0
    return { state: away >= AWAY_NEEDED ? { stable: 0, armed: true, away: 0 } : { ...s, away }, capture: false }
  }
  const ok = i.diff < STILL_T && i.coverage !== undefined && i.coverage >= (i.minCover ?? MIN_COVER) && i.coverage <= MAX_COVER
  const stable = ok ? s.stable + 1 : 0
  return stable >= STABLE_NEEDED ? { state: { stable: 0, armed: false, away: 0 }, capture: true } : { state: { ...s, stable }, capture: false }
}
