import { describe, expect, it } from 'vitest'
import { capsule, wxFilter, wxTip } from './plan'
import type { Item } from './db'

const mk = (id: number, category: string, color: string, extra: Partial<Item> = {}): Item => ({ id, name: String(id), category, color, colors: [color], pattern: 'uni', seasons: [], occasions: [], fit: 'regular', condition: 'gut', tags: [], fav: false, status: 'clean', wornCount: 0, img: new Blob(), thumb: new Blob(), createdAt: 0, ...extra })

describe('plan', () => {
  it('Wetter -> Filter', () => {
    expect(wxFilter({ tmax: 4, tmin: 0, rain: 0, wind: 5 })).toEqual({ season: 'Winter', cold: true })
    expect(wxFilter({ tmax: 28, tmin: 18, rain: 10, wind: 5 })).toEqual({ season: 'Sommer', cold: false })
    expect(wxFilter({ tmax: 24, tmin: 18, rain: 80, wind: 5 }).cold).toBe(true)
    expect(wxTip({ tmax: 20, tmin: 6, rain: 60, wind: 10 })).toMatch(/Regen.*Zwiebellook/)
  })
  const wardrobe = [
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => mk(i, 'Oberteil', i % 2 ? '#ffffff' : '#151515')),
    mk(10, 'Hose', '#151515'), mk(11, 'Hose', '#4a6a94'), mk(12, 'Schuhe', '#f2f2ee'), mk(13, 'Jacke', '#b58a52', { seasons: ['Winter'] }), mk(14, 'Hose', '#d02a2a', { status: 'laundry' }),
  ]
  it('Kapsel: Menge, Jacke nur bei Kälte, keine Wäsche, ein Plan-Eintrag pro Tag', () => {
    const cold = capsule(wardrobe, { days: 7, temp: 'kalt', occasions: [] })
    expect(cold.items.some((i) => i.id === 13)).toBe(true)
    expect(cold.items.some((i) => i.id === 14)).toBe(false)
    expect(cold.plan).toHaveLength(7)
    expect(cold.plan.every((d) => d.length >= 2)).toBe(true)
    expect(capsule(wardrobe, { days: 7, temp: 'warm', occasions: [] }).items.some((i) => i.id === 13)).toBe(false)
    expect(cold.items.length).toBeLessThan(wardrobe.length)
  })
  it('leerer Schrank crasht nicht', () => { expect(capsule([], { days: 3, temp: 'mild', occasions: [] }).plan).toHaveLength(3) })
})
