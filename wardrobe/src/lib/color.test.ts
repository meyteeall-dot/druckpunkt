import { describe, expect, it } from 'vitest'
import { colorName, contrastRatio, dominantColors, harmonyScore, hexToRgb, palette, rgbToHex, simulateCvd } from './color'

describe('color', () => {
  it('hex <-> rgb', () => { expect(rgbToHex(hexToRgb('#1a2b3c'))).toBe('#1a2b3c'); expect(hexToRgb('#fff')).toEqual([255, 255, 255]) })
  it('palettes', () => {
    expect(palette('#ff0000', 'komplementaer')).toEqual(['#ff0000', '#00ffff'])
    expect(palette('#ff0000', 'triadisch')).toEqual(['#ff0000', '#00ff00', '#0000ff'])
    expect(palette('#3366cc', 'monochrom')).toHaveLength(5)
  })
  it('Farbnamen', () => { expect(colorName('#101a40')).toBe('Marineblau'); expect(colorName('#000000')).toBe('Schwarz'); expect(colorName('#fafafa')).toBe('Weiß') })
  it('Kontrast', () => { expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0); expect(contrastRatio('#777', '#777')).toBe(1) })
  it('Harmonie', () => {
    expect(harmonyScore(['#111111', '#ffffff', '#808080']).score).toBeGreaterThan(85)
    expect(harmonyScore(['#2b5fd0', '#ef7d1f']).notes.join()).toMatch(/Komplement/)
    expect(harmonyScore(['#ff0000', '#00ff00', '#0000ff', '#ffff00']).score).toBeLessThan(harmonyScore(['#2b5fd0', '#111111']).score)
    expect(harmonyScore(['#ff0000']).score).toBe(0)
  })
  it('k-means findet beide Farben', () => {
    const px = new Uint8ClampedArray(40 * 4)
    for (let i = 0; i < 40; i++) px.set(i < 30 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4)
    expect(dominantColors(px, 2)).toEqual(['#ff0000', '#0000ff'])
  })
  it('Farbenblind: Rot und Grün werden ähnlich', () => {
    const [a, b] = [simulateCvd('#ff0000', 'deuteranopie'), simulateCvd('#00aa00', 'deuteranopie')]
    expect(hexToRgb(a)[0] - hexToRgb(b)[0]).toBeLessThan(120)
  })
})
