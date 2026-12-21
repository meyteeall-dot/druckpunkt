import { describe, expect, it } from 'vitest'
import { periodOf, review } from './review'
import { dusty, nextSeason, rotation, seasonKey, seasonOf, STORED } from './season'
import type { Item, Outfit } from './db'

const mk = (id: number, category: string, color: string, x: Partial<Item> = {}): Item => ({ id, name: 'T' + id, category, color, colors: [color], pattern: 'uni', seasons: [], occasions: [], fit: 'regular', condition: 'gut', tags: [], fav: false, status: 'clean', wornCount: 0, img: new Blob(), thumb: new Blob(), createdAt: 0, ...x })
describe('review', () => {
  const items = [mk(1, 'Oberteil', '#ffffff'), mk(2, 'Hose', '#151515'), mk(3, 'Schmuck', '#d4af37'), mk(4, 'Jacke', '#b58a52')]
  const outfits: Outfit[] = [{ id: 1, name: 'A', tags: [], fav: false, createdAt: 0, occasion: 'Arbeit', layers: [1, 2, 3].map((itemId) => ({ itemId, x: 0, y: 0, s: 10, r: 0 })) }, { id: 2, name: 'B', tags: [], fav: false, createdAt: 0, layers: [{ itemId: 1, x: 0, y: 0, s: 10, r: 0 }] }]
  const cal = [{ date: '2026-12-01', outfitId: 1 }, { date: '2026-12-02', outfitId: 1 }, { date: '2026-12-03', outfitId: 2 }, { date: '2026-11-30', outfitId: 1 }, { date: '2026-12-05', outfitId: 99 }]
  it('Zeitraum', () => { expect(periodOf('month', new Date(2026, 1, 10))).toEqual({ from: '2026-02-01', to: '2026-02-28' }); expect(periodOf('year', new Date(2026, 5, 1)).to).toBe('2026-12-31') })
  const r = review(cal, outfits, items, '2026-12-01', '2026-12-31')
  it('zählt nur Tage im Zeitraum mit bekanntem Outfit', () => { expect(r.days).toBe(3); expect(r.uniqueOutfits).toBe(2); expect(r.topOutfit.outfit.name).toBe('A'); expect(r.topOccasion).toBe('Arbeit'); expect(r.streak).toBe(3) })
  it('Lieblingsteil, Farben ohne Schmuck, ungenutzte ohne Schmuck', () => {
    expect(r.topItems[0]).toMatchObject({ n: 3 }); expect(r.topItems[0].item.id).toBe(1)
    expect(r.topColors.map((c) => c.name)).not.toContain('Gold'); expect(r.unused.map((i) => i.id)).toEqual([4])
  })
})
describe('season', () => {
  it('Saison und Schlüssel (Januar gehört zum Winter des Vorjahres)', () => {
    expect(seasonOf(new Date(2026, 6, 1))).toBe('Sommer'); expect(nextSeason('Winter')).toBe('Frühling'); expect(nextSeason('Herbst')).toBe('Winter')
    expect(seasonKey(new Date(2027, 0, 15))).toBe('2026-Winter'); expect(seasonKey(new Date(2026, 11, 15))).toBe('2026-Winter')
  })
  const w = [mk(1, 'Jacke', '#000', { seasons: ['Winter'] }), mk(2, 'Oberteil', '#000', { seasons: ['Sommer'] }), mk(3, 'Hose', '#000'), mk(4, 'Oberteil', '#000', { seasons: ['Sommer'], tags: [STORED] }), mk(5, 'Jacke', '#000', { seasons: ['Winter'], tags: [STORED] })]
  it('Rotation im Winter: Sommerteil einlagern, eingelagerte Winterjacke rausholen, Ganzjahresteil bleibt', () => {
    const r = rotation(w, 'Winter'); expect(r.pack.map((i) => i.id)).toEqual([2]); expect(r.unpack.map((i) => i.id)).toEqual([5])
  })
  it('Staub: nur tragbare, saubere, lange ungetragene', () => {
    const now = Date.now(); const d = dusty([mk(1, 'Hose', '#000', { lastWorn: now - 200 * 864e5 }), mk(2, 'Hose', '#000', { lastWorn: now - 5 * 864e5 }), mk(3, 'Hose', '#000', { status: 'lost' }), mk(4, 'Oberteil', '#000', { seasons: ['Sommer'] })], 'Winter', 120, now)
    expect(d.map((i) => i.id)).toEqual([1])
  })
})
