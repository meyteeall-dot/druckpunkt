import { describe, expect, it } from 'vitest'
import { completions, outfitScore, randomOutfit, slotOf, withItem } from './outfit'
import type { Item } from './db'

const mk = (id: number, category: string, color: string, x: Partial<Item> = {}): Item => ({ id, name: String(id), category, color, colors: [color], pattern: 'uni', seasons: [], occasions: [], fit: 'regular', condition: 'gut', tags: [], fav: false, status: 'clean', wornCount: 0, img: new Blob(), thumb: new Blob(), createdAt: 0, ...x })
const all = [mk(1, 'Oberteil', '#ffffff'), mk(2, 'Hose', '#151515'), mk(3, 'Schuhe', '#f2f2ee'), mk(4, 'Kleid', '#bf5f3d'), mk(5, 'Oberteil', '#d02a2a')]
const map = new Map(all.map((i) => [i.id!, i]))

describe('Schmuck', () => {
  const j = (id: number, sub: string, x: Partial<Item> = {}) => mk(id, 'Schmuck', '#d4af37', { sub, ...x })
  const kette = j(20, 'Kette', { pairedWith: [21] }), anh = j(21, 'Anhänger', { pairedWith: [20] }), ring = j(22, 'Ring')
  const m = new Map([kette, anh, ring, ...all].map((i) => [i.id!, i]))
  it('Anhänger bringt seine Kette mit, Ring bleibt einzeln, beide dürfen zusammen', () => {
    expect(withItem([], anh, m).map((l) => l.itemId).sort()).toEqual([20, 21])
    expect(withItem(withItem([], ring, m), anh, m).map((l) => l.itemId).sort()).toEqual([20, 21, 22])
  })
  it('Kaputte Kette kommt nicht mit', () => {
    const k2 = { ...kette, status: 'broken' as const }; const m2 = new Map(m); m2.set(20, k2)
    expect(withItem([], anh, m2).map((l) => l.itemId)).toEqual([21])
  })
  it('Schmuck zählt nicht zum Farbscore', () => { const L = withItem(withItem([], all[0], m), all[1], m); expect(outfitScore(withItem(L, ring, m), m).score).toBe(outfitScore(L, m).score) })
  it('Anhänger ohne Kette: Ketten werden vorgeschlagen; verlorene nicht', () => {
    const lone = { ...anh, pairedWith: [] }; const k = j(30, 'Kette'), lost = j(31, 'Kette', { status: 'lost' })
    const c = completions([...all, lone, k, lost], withItem([], lone, new Map([lone, k, lost].map((i) => [i.id!, i]))))
    expect(c.Schmuck?.map((i) => i.id)).toEqual([30])
  })
})

describe('outfit', () => {
  it('Slots', () => { expect(slotOf('Rock')).toBe('Unten'); expect(slotOf('Mütze')).toBe('Extras') })
  it('Teil im selben Slot ersetzt das alte, Kleid verdrängt Oberteil+Hose', () => {
    let L = withItem([], all[0], map); L = withItem(L, all[1], map); L = withItem(L, all[4], map)
    expect(L.map((l) => l.itemId).sort()).toEqual([2, 5])
    expect(withItem(L, all[3], map).map((l) => l.itemId)).toEqual([4])
  })
  it('Zufalls-Outfit nutzt nur saubere Teile', () => {
    const dirty = all.map((i) => (i.id === 1 ? { ...i, status: 'laundry' as const } : i))
    for (let n = 0; n < 10; n++) expect(randomOutfit(dirty, {}).some((l) => l.itemId === 1)).toBe(false)
  })
  it('Anlass ohne markierte Schuhe: Schuhe kommen trotzdem dazu', () => {
    const a = [{ ...all[3], occasions: ['Festlich'] }, all[2]]
    expect(randomOutfit(a, { occasion: 'Festlich' }).map((l) => l.itemId).sort()).toEqual([3, 4])
  })
  it('Vervollständigen schlägt fehlenden Slot vor', () => {
    const c = completions(all, withItem([], all[0], map))
    expect(c.Unten?.[0].id).toBe(2); expect(c.Oberteil).toBeUndefined()
  })
})
