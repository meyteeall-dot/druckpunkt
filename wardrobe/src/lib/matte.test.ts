import { describe, expect, it } from 'vitest'
import { refineAlpha } from './matte'
import { applyAdj, grayWorld, NO_ADJ } from './adjust'

const img = (w: number, h: number, a: (x: number, y: number) => number) => { const p = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; p[i] = 200; p[i + 1] = 100; p[i + 2] = 50; p[i + 3] = a(x, y) } return p }
describe('refineAlpha', () => {
  it('entfernt kleine Inseln, behält das große Motiv', () => {
    const w = 40, p = img(w, w, (x, y) => (x > 8 && x < 30 && y > 8 && y < 30 ? 255 : x < 3 && y < 3 ? 255 : 0))
    refineAlpha(p, w, w); expect(p[(1 * w + 1) * 4 + 3]).toBe(0); expect(p[(20 * w + 20) * 4 + 3]).toBe(255)
  })
  it('zieht schwache Transparenz weg', () => {
    const w = 20, p = img(w, w, (x) => (x < 10 ? 255 : 20)); refineAlpha(p, w, w); expect(p[(5 * w + 15) * 4 + 3]).toBe(0)
  })
})
describe('adjust', () => {
  it('Weißabgleich dämpft den warmen Rotstich', () => {
    const p = img(4, 4, () => 255), [r, , b] = grayWorld(p); expect(r).toBeLessThan(1); expect(b).toBeGreaterThan(1)
  })
  it('warm macht rötlicher, ohne Änderung bleibt es gleich', () => {
    const p = img(2, 2, () => 255); expect(applyAdj(p, { ...NO_ADJ, warm: 100 })[0]).toBeGreaterThan(200); expect(Array.from(applyAdj(p, NO_ADJ).slice(0, 4))).toEqual([200, 100, 50, 255])
  })
})
