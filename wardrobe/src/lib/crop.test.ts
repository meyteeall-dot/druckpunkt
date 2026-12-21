import { describe, expect, it } from 'vitest'
import { guessArea, squareAround, subjectBox } from './crop'

const img = (w: number, h: number, fill: (x: number, y: number) => number[]) => {
  const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(fill(x, y), (y * w + x) * 4); return d
}
describe('crop', () => {
  it('alpha: findet das Motiv und ignoriert einzelne Störpixel', () => {
    const d = img(100, 80, (x, y) => (x >= 30 && x < 60 && y >= 20 && y < 70 ? [200, 0, 0, 255] : x === 2 && y === 2 ? [0, 0, 0, 255] : [0, 0, 0, 0]))
    expect(subjectBox(d, 100, 80, 'alpha')).toEqual({ x: 30, y: 20, w: 30, h: 50 })
  })
  it('alpha: leeres Bild ergibt undefined', () => { expect(subjectBox(img(20, 20, () => [0, 0, 0, 0]), 20, 20, 'alpha')).toBeUndefined() })
  it('corner: weißer Hintergrund, farbiges Motiv', () => {
    const d = img(100, 100, (x, y) => (x >= 50 && x < 90 && y >= 10 && y < 40 ? [20, 60, 200, 255] : [250, 250, 250, 255]))
    expect(subjectBox(d, 100, 100, 'corner')).toEqual({ x: 50, y: 10, w: 40, h: 30 })
  })
  it('corner: ohne klaren Hintergrund (alles anders als die Ecken) undefined', () => {
    const d = img(50, 50, (x, y) => ((x < 2 || x > 47) && (y < 2 || y > 47) ? [255, 255, 255, 255] : [10, 10, 10, 255]))
    expect(subjectBox(d, 50, 50, 'corner')).toBeUndefined()
  })
  it('Quadrat zentriert um die Box, mit Rand', () => {
    const s = squareAround({ x: 10, y: 10, w: 100, h: 50 }, 0.1)
    expect(s.w).toBe(120); expect(s.h).toBe(120); expect(s.x + s.w / 2).toBe(60); expect(s.y + s.h / 2).toBe(35)
  })
})

describe('guessArea', () => {
  it('erkennt Schmuck, Schuhe, Kleidung', () => {
    expect(guessArea({ x: 0, y: 0, w: 10, h: 10 }, 72, 54)).toBe('Schmuck')
    expect(guessArea({ x: 0, y: 0, w: 40, h: 24 }, 72, 54)).toBe('Schuhe')
    expect(guessArea({ x: 0, y: 0, w: 40, h: 50 }, 72, 54)).toBe('Kleidung')
  })
})
