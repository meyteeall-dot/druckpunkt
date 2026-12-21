import type { Item, Layer } from './db'
import { harmonyScore } from './color'

export type Slot = 'Oberteil' | 'Unten' | 'Kleid' | 'Jacke' | 'Schuhe' | 'Schmuck' | 'Extras'
export const SLOTS: Slot[] = ['Oberteil', 'Unten', 'Kleid', 'Jacke', 'Schuhe', 'Schmuck', 'Extras']
export const slotOf = (cat: string): Slot =>
  cat === 'Oberteil' ? 'Oberteil' : cat === 'Hose' || cat === 'Rock' ? 'Unten' : cat === 'Kleid' ? 'Kleid' : cat === 'Jacke' ? 'Jacke' : cat === 'Schuhe' ? 'Schuhe' : cat === 'Schmuck' ? 'Schmuck' : 'Extras'

const POS: Record<Slot, [number, number, number]> = {
  Oberteil: [50, 24, 38], Unten: [50, 60, 38], Kleid: [50, 42, 50], Jacke: [24, 30, 36], Schuhe: [50, 88, 30], Schmuck: [80, 78, 14], Extras: [80, 74, 24],
}
// Schmuck liegt je Typ an passender Stelle des Flat-Lays: Kette am Halsausschnitt, Anhänger daran, Ring/Uhr/Armband seitlich.
const JPOS: Record<string, [number, number, number]> = { Kette: [50, 12, 24], Anhänger: [50, 20, 9], Ring: [84, 48, 10], Ohrringe: [26, 10, 12], Armband: [82, 62, 14], Uhr: [82, 36, 13], Brosche: [38, 22, 8] }
export const defaultLayer = (it: Item, extrasIndex = 0): Layer => {
  const slot = slotOf(it.category)
  const [x, y, sc] = slot === 'Schmuck' && it.sub && JPOS[it.sub] ? JPOS[it.sub] : POS[slot]
  const stack = slot === 'Extras' || (slot === 'Schmuck' && !(it.sub && JPOS[it.sub]))
  return { itemId: it.id!, x: stack ? x - extrasIndex * 6 : x, y: stack ? y - extrasIndex * 20 : y, s: sc, r: 0 }
}

// Schmuck (Gold/Silber) zählt nicht zum Farbscore, sonst würde jedes Metall den Look „unruhig“ machen.
export const outfitScore = (layers: Layer[], items: Map<number, Item>) =>
  harmonyScore(layers.map((l) => items.get(l.itemId)).filter((i): i is Item => !!i && i.category !== 'Schmuck').map((i) => i.color))

/** Setzt ein Teil in seinen Slot (ersetzt das vorherige im Slot; Kleid ersetzt Oberteil+Unten). Schmuck und Extras dürfen mehrfach; Schmuck bringt zusammengehörige Teile (Anhänger ↔ Kette) mit, wenn sie sauber sind. */
export function withItem(layers: Layer[], it: Item, items: Map<number, Item>): Layer[] {
  const slot = slotOf(it.category), multi = slot === 'Extras' || slot === 'Schmuck'
  const clash = (l: Layer) => {
    const o = items.get(l.itemId); if (!o) return true
    const os = slotOf(o.category)
    return multi ? o.id === it.id : os === slot || (slot === 'Kleid' && (os === 'Oberteil' || os === 'Unten')) || (os === 'Kleid' && (slot === 'Oberteil' || slot === 'Unten'))
  }
  const same = layers.filter((l) => slotOf(items.get(l.itemId)?.category ?? '') === slot).length
  const out = [...layers.filter((l) => !clash(l)), defaultLayer(it, multi ? same : 0)]
  if (slot === 'Schmuck') for (const pid of it.pairedWith ?? []) { const p = items.get(pid); if (p && p.status === 'clean' && !out.some((l) => l.itemId === pid)) out.push(defaultLayer(p, 0)) }
  return out
}

type Filter = { season?: string; occasion?: string; cold?: boolean; seed?: Item }
const usable = (i: Item) => i.status === 'clean' && !i.deletedAt && !i.tags.includes('Eingelagert')
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

/** Probiert viele Zufallskombinationen und nimmt die mit dem besten Farb-Score. */
export function randomOutfit(all: Item[], f: Filter): Layer[] {
  const ok = all.filter((i) => usable(i) && (!f.season || !i.seasons.length || i.seasons.includes(f.season)) && (!f.occasion || !i.occasions.length || i.occasions.includes(f.occasion)))
  // Schuhe/Jacke/Extras: ohne passende Markierung lieber irgendein sauberes Teil als keins
  const by = (s: Slot) => { const m = ok.filter((i) => slotOf(i.category) === s); return m.length || !['Schuhe', 'Jacke', 'Extras', 'Schmuck'].includes(s) ? m : all.filter((i) => usable(i) && slotOf(i.category) === s) }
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
    if (by('Schmuck').length && Math.random() < 0.7) L = withItem(L, pick(by('Schmuck')), map)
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
    if (have.has(s) || s === 'Extras' || s === 'Schmuck' || (s === 'Kleid' && (have.has('Oberteil') || have.has('Unten'))) || ((s === 'Oberteil' || s === 'Unten') && have.has('Kleid'))) continue
    const ranked = all.filter((i) => usable(i) && slotOf(i.category) === s)
      .map((i) => ({ i, sc: outfitScore(withItem(layers, i, map), new Map([...map, [i.id!, i]])).score })).sort((a, b) => b.sc - a.sc).slice(0, 3)
    if (ranked.length) out[s] = ranked.map((r) => r.i)
  }
  // Anhänger ohne Kette (oder umgekehrt): passende saubere Gegenstücke vorschlagen
  const types = new Set(layers.map((l) => map.get(l.itemId)).filter((i) => i && slotOf(i.category) === 'Schmuck').map((i) => i!.sub))
  const need = types.has('Anhänger') && !types.has('Kette') ? 'Kette' : types.has('Kette') && !types.has('Anhänger') ? 'Anhänger' : undefined
  const match = need ? all.filter((i) => usable(i) && i.category === 'Schmuck' && i.sub === need).slice(0, 3) : []
  if (match.length) out.Schmuck = match
  return out
}
