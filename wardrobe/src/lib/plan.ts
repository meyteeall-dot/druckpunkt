import type { Item } from './db'
import { harmonyScore, hexToHsl } from './color'
import { slotOf } from './outfit'

export interface Wx { tmax: number; tmin: number; rain: number; wind: number }

/** Übersetzt Wetter in Filter für den Outfit-Generator. */
export function wxFilter(w: Wx) {
  const season = w.tmax < 8 ? 'Winter' : w.tmax < 15 ? 'Herbst' : w.tmax < 22 ? 'Frühling' : 'Sommer'
  return { season, cold: w.tmax < 16 || w.rain >= 50 || w.wind >= 40 }
}
export function wxTip(w: Wx): string {
  const tips = [`${Math.round(w.tmin)}–${Math.round(w.tmax)} °C`]
  if (w.rain >= 50) tips.push(`${w.rain} % Regen: wasserfeste Jacke und Schuhe`)
  else if (w.rain >= 25) tips.push('leichter Regen möglich')
  if (w.wind >= 40) tips.push('windig, eine Jacke schadet nicht')
  if (w.tmax - w.tmin >= 12) tips.push('großer Tag-Nacht-Unterschied: Schichten (Zwiebellook)')
  return tips.join(' · ')
}

const neutral = (hex: string) => { const [, s, l] = hexToHsl(hex); return s < 0.14 || l < 0.12 || l > 0.92 }

export interface PackOpts { days: number; temp: 'kalt' | 'mild' | 'warm'; occasions: string[] }
export interface Pack { items: Item[]; plan: Item[][] }

/** Kapselgarderobe: wenige Teile, möglichst viele Kombinationen (Neutrale als Basis, Tops passend zu Hosen). */
export function capsule(all: Item[], o: PackOpts): Pack {
  const season = o.temp === 'kalt' ? ['Winter', 'Herbst'] : o.temp === 'warm' ? ['Sommer', 'Frühling'] : ['Frühling', 'Herbst']
  const ok = all.filter((i) => i.status === 'clean' && !i.deletedAt && !i.tags.includes('Eingelagert') && (!i.seasons.length || i.seasons.some((s) => season.includes(s))) &&
    (!o.occasions.length || !i.occasions.length || i.occasions.some((x) => o.occasions.includes(x))))
  const of = (s: string) => ok.filter((i) => slotOf(i.category) === s)
  const rank = (a: Item[]) => [...a].sort((x, y) => Number(neutral(y.color)) - Number(neutral(x.color)) || y.wornCount - x.wornCount)
  const nBot = Math.min(4, Math.max(1, Math.ceil(o.days / 3))), nTop = Math.min(7, Math.max(2, Math.ceil(o.days / 2)))
  const bots = rank(of('Unten')).slice(0, nBot)
  const tops: Item[] = []
  for (const t of rank(of('Oberteil'))) {
    if (tops.length >= nTop) break
    if (!bots.length || bots.every((b) => harmonyScore([t.color, b.color]).score >= 75)) tops.push(t)
  }
  for (const t of rank(of('Oberteil'))) if (tops.length < Math.min(nTop, 3) && !tops.includes(t)) tops.push(t) // Mindestmenge
  const dress = o.occasions.some((x) => ['Date', 'Party', 'Festlich'].includes(x)) ? of('Kleid').slice(0, 1) : []
  const jacket = o.temp === 'warm' ? [] : rank(of('Jacke')).slice(0, o.temp === 'kalt' ? 2 : 1)
  const shoes = rank(of('Schuhe')).slice(0, o.days > 4 ? 2 : 1)
  const extras = rank(of('Extras')).slice(0, 2)
  const items = [...tops, ...bots, ...dress, ...jacket, ...shoes, ...extras]
  const plan: Item[][] = Array.from({ length: o.days }, (_, d) => {
    const base = dress.length && d % 4 === 3 ? [dress[0]] : [tops[d % tops.length], bots[(d + Math.floor(d / Math.max(1, tops.length))) % Math.max(1, bots.length)]]
    return [...base, ...jacket.slice(0, 1), shoes[d % Math.max(1, shoes.length)]].filter(Boolean) as Item[]
  })
  return { items, plan }
}
