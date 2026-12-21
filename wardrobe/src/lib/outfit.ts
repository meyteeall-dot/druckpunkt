import type { Item, Layer } from './db'
import { harmonyScore } from './color'

export type Slot = 'Oberteil' | 'Unten' | 'Kleid' | 'Jacke' | 'Schuhe' | 'Extras'
export const SLOTS: Slot[] = ['Oberteil', 'Unten', 'Kleid', 'Jacke', 'Schuhe', 'Extras']
export const slotOf = (cat: string): Slot =>
  cat === 'Oberteil' ? 'Oberteil' : cat === 'Hose' || cat === 'Rock' ? 'Unten' : cat === 'Kleid' ? 'Kleid' : cat === 'Jacke' ? 'Jacke' : cat === 'Schuhe' ? 'Schuhe' : 'Extras'

const POS: Record<Slot, [number, number, number]> = {
  Oberteil: [50, 24, 38], Unten: [50, 60, 38], Kleid: [50, 42, 50], Jacke: [24, 30, 36], Schuhe: [50, 88, 30], Extras: [80, 74, 24],
}
export const defaultLayer = (it: Item, extrasIndex = 0): Layer => {
  const [x, y, s] = POS[slotOf(it.category)]
  return { itemId: it.id!, x: slotOf(it.category) === 'Extras' ? x - extrasIndex * 6 : x, y: slotOf(it.category) === 'Extras' ? y - extrasIndex * 20 : y, s, r: 0 }
}

export const outfitScore = (layers: Layer[], items: Map<number, Item>) =>
  harmonyScore(layers.map((l) => items.get(l.itemId)?.color).filter((c): c is string => !!c))

/** Setzt ein Teil in seinen Slot (ersetzt das vorherige im Slot; Kleid ersetzt Oberteil+Unten). */
export function withItem(layers: Layer[], it: Item, items: Map<number, Item>): Layer[] {
  const slot = slotOf(it.category)
  const clash = (l: Layer) => {
    const o = items.get(l.itemId); if (!o) return true
    const os = slotOf(o.category)
    return slot === 'Extras' ? o.id === it.id : os === slot || (slot === 'Kleid' && (os === 'Oberteil' || os === 'Unten')) || (os === 'Kleid' && (slot === 'Oberteil' || slot === 'Unten'))
  }
  const extras = layers.filter((l) => slotOf(items.get(l.itemId)?.category ?? '') === 'Extras').length
  return [...layers.filter((l) => !clash(l)), defaultLayer(it, slot === 'Extras' ? extras : 0)]
}

type Filter = { season?: string; occasion?: string; cold?: boolean; seed?: Item }
const usable = (i: Item) => i.status === 'clean' && !i.deletedAt
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

/** Probiert viele Zufallskombinationen und nimmt die mit dem besten Farb-Score. */
export function randomOutfit(all: Item[], f: Filter): Layer[] {
  const ok = all.filter((i) => usable(i) && (!f.season || !i.seasons.length || i.seasons.includes(f.season)) && (!f.occasion || !i.occasions.length || i.occasions.includes(f.occasion)))
  // Schuhe/Jacke/Extras: ohne passende Markierung lieber irgendein sauberes Teil als keins
  const by = (s: Slot) => { const m = ok.filter((i) => slotOf(i.category) === s); return m.length || !['Schuhe', 'Jacke', 'Extras'].includes(s) ? m : all.filter((i) => usable(i) && slotOf(i.category) === s) }
  const map = new Map(all.map((i) => [i.id!, i]))
  let best: Layer[] = [], bs = -1
  for (let n = 0; n < 40; n++) {
    let L: Layer[] = []
    const dress = by('Kleid'), tops = by('Oberteil'), bots = by('Unten')
    const useDress = f.seed ? slotOf(f.seed.category) === 'Kleid' : dress.length && (!tops.length || !bots.length || Math.random() < 0.25)
    if (useDress) L = withItem(L, pick(dress), map)
    else { if (tops.length) L = withItem(L, pick(tops), map); if (bots.length) L = withItem(L, pick(bots), map) }
    if (by('Schuhe').length) L = withItem(L, pick(by('Schuhe')), map)
    if (f.cold && by('Jacke').length) L = withItem(L, pick(by('Jacke')), map)
    if (by('Extras').length && Math.random() < 0.5) L = withItem(L, pick(by('Extras')), map)
    if (f.seed) L = withItem(L, f.seed, map)
    const s = outfitScore(L, map).score
    if (s > bs) { bs = s; best = L }
  }
  return best
}

/** Für jeden leeren Slot die 3 Teile, die den Score am meisten heben. */
export function completions(all: Item[], layers: Layer[]): Partial<Record<Slot, Item[]>> {
  const map = new Map(all.map((i) => [i.id!, i]))
  const have = new Set(layers.map((l) => slotOf(map.get(l.itemId)?.category ?? '')))
  const out: Partial<Record<Slot, Item[]>> = {}
  for (const s of SLOTS) {
    if (have.has(s) || s === 'Extras' || (s === 'Kleid' && (have.has('Oberteil') || have.has('Unten'))) || ((s === 'Oberteil' || s === 'Unten') && have.has('Kleid'))) continue
    const ranked = all.filter((i) => usable(i) && slotOf(i.category) === s)
      .map((i) => ({ i, sc: outfitScore(withItem(layers, i, map), new Map([...map, [i.id!, i]])).score })).sort((a, b) => b.sc - a.sc).slice(0, 3)
    if (ranked.length) out[s] = ranked.map((r) => r.i)
  }
  return out
}
