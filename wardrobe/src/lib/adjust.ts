export interface Adj { warm: number; bright: number; sat: number; wb: [number, number, number] }
export const NO_ADJ: Adj = { warm: 0, bright: 0, sat: 0, wb: [1, 1, 1] }

/** Graue-Welt-Weißabgleich über die sichtbaren Pixel: Verstärkungen je Kanal (begrenzt), gegen warmes Zimmerlicht. */
export function grayWorld(px: Uint8ClampedArray): [number, number, number] {
  let r = 0, g = 0, b = 0, n = 0
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++ }
  if (!n) return [1, 1, 1]
  const m = (r + g + b) / 3, c = (v: number) => Math.min(1.5, Math.max(0.67, m / Math.max(1, v)))
  return [c(r), c(g), c(b)]
}

/** Wärme (−100 kühl … +100 warm), Helligkeit (−100…100), Sättigung (−100…100) auf Kopie anwenden. Alpha bleibt. */
export function applyAdj(src: Uint8ClampedArray, a: Adj): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(src.length), k = a.warm * 0.003, add = a.bright * 1.6, s = 1 + a.sat / 100
  for (let i = 0; i < src.length; i += 4) {
    let r = src[i] * a.wb[0] * (1 + k), g = src[i + 1] * a.wb[1], b = src[i + 2] * a.wb[2] * (1 - k)
    r += add; g += add; b += add
    const l = 0.299 * r + 0.587 * g + 0.114 * b
    out[i] = l + (r - l) * s; out[i + 1] = l + (g - l) * s; out[i + 2] = l + (b - l) * s; out[i + 3] = src[i + 3]
  }
  return out
}
