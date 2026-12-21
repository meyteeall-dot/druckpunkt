import { describe, expect, it } from 'vitest'
import { capsulePick, comboCount, gaps, resalePrice, sellText, sustainability, wishMatch } from './shop'
import { bestStreak, dayKey, streak } from './streak'
import type { Item } from './db'

const mk = (id: number, category: string, color: string, x: Partial<Item> = {}): Item => ({ id, name: 'T' + id, category, color, colors: [color], pattern: 'uni', seasons: [], occasions: [], fit: 'regular', condition: 'gut', tags: [], fav: false, status: 'clean', wornCount: 0, img: new Blob(), thumb: new Blob(), createdAt: 0, ...x })

describe('shop', () => {
  const w = [mk(1, 'Oberteil', '#ffffff'), mk(2, 'Hose', '#151515'), mk(3, 'Schuhe', '#f2f2ee')]
  it('Kombinationen zählen und wachsen mit neuen Teilen', () => {
    expect(comboCount(w)).toBe(1)
    expect(comboCount([...w, mk(4, 'Oberteil', '#151515')])).toBe(2)
    expect(comboCount([...w, mk(5, 'Oberteil', '#151515', { status: 'laundry' })])).toBe(1)
  })
  it('Lücken: vorhandene Basics fehlen nicht, sortiert nach Zuwachs', () => {
    const g = gaps(w)
    expect(g.find((x) => x.name === 'Weißes Basic-Shirt')).toBeUndefined()
    expect(g.find((x) => x.name === 'Schwarze Hose')).toBeUndefined()
    expect(g.length).toBeGreaterThan(3)
    expect(g[0].gain).toBeGreaterThanOrEqual(g[g.length - 1].gain)
  })
  it('Wunschliste: ähnliches Teil erkennen, passende zählen', () => {
    const r = wishMatch({ color: '#fafafa', category: 'Oberteil' }, w)
    expect(r.similar?.id).toBe(1); expect(r.fits).toBe(1)
    expect(wishMatch({ category: 'Hose' }, w).fits).toBe(0)
  })
  it('Kapsel nimmt höchstens n Teile, nur saubere', () => {
    const many = Array.from({ length: 40 }, (_, i) => mk(i + 1, ['Oberteil', 'Hose', 'Schuhe', 'Jacke'][i % 4], '#151515', { status: i === 0 ? 'laundry' : 'clean' }))
    const c = capsulePick(many, 12); expect(c.length).toBeLessThanOrEqual(12); expect(c.some((i) => i.status !== 'clean')).toBe(false)
  })
  it('Nachhaltigkeit: leer = 0, viel getragen = hoch', () => {
    expect(sustainability([]).score).toBe(0)
    expect(sustainability([mk(1, 'Hose', '#000', { wornCount: 40 })]).score).toBeGreaterThanOrEqual(80)
  })
  it('Verkauf', () => { expect(resalePrice(100, 'gut')).toBe(35); expect(resalePrice(undefined, 'gut')).toBeUndefined(); expect(sellText(mk(1, 'Hose', '#000', { brand: 'X', size: 'M' }), 30)).toMatch(/Größe M.*Preis: 30/s) })
})
describe('streak', () => {
  const d = (n: number) => { const x = new Date('2026-12-21T12:00:00'); x.setDate(x.getDate() - n); return dayKey(x) }
  const today = new Date('2026-12-21T12:00:00')
  it('zählt Folge ab heute oder gestern', () => {
    expect(streak([d(0), d(1), d(2)], today)).toBe(3)
    expect(streak([d(1), d(2)], today)).toBe(2)
    expect(streak([d(2), d(3)], today)).toBe(0)
    expect(streak([], today)).toBe(0)
  })
  it('beste Serie', () => { expect(bestStreak([d(10), d(9), d(8), d(5), d(4)])).toBe(3) })
})
