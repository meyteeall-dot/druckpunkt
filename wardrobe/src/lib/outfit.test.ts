import { describe, expect, it } from 'vitest'
import { completions, randomOutfit, slotOf, withItem } from './outfit'
import type { Item } from './db'

const mk = (id: number, category: string, color: string): Item => ({ id, name: String(id), category, color, colors: [color], pattern: 'uni', seasons: [], occasions: [], fit: 'regular', condition: 'gut', tags: [], fav: false, status: 'clean', wornCount: 0, img: new Blob(), thumb: new Blob(), createdAt: 0 })
const all = [mk(1, 'Oberteil', '#ffffff'), mk(2, 'Hose', '#151515'), mk(3, 'Schuhe', '#f2f2ee'), mk(4, 'Kleid', '#bf5f3d'), mk(5, 'Oberteil', '#d02a2a')]
const map = new Map(all.map((i) => [i.id!, i]))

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
