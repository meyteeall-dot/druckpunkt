import type { Item, Outfit } from './db'
import { colorName } from './color'
import { bestStreak, dayKey } from './streak'

export const periodOf = (kind: 'month' | 'year', ref: Date) => kind === 'month'
  ? { from: dayKey(new Date(ref.getFullYear(), ref.getMonth(), 1)), to: dayKey(new Date(ref.getFullYear(), ref.getMonth() + 1, 0)) }
  : { from: `${ref.getFullYear()}-01-01`, to: `${ref.getFullYear()}-12-31` }

const top = <K,>(m: Map<K, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n)

/** Rückblick aus den Kalendereinträgen eines Zeitraums (Datum-Strings, beidseitig inklusive). */
export function review(calendar: { date: string; outfitId: number }[], outfits: Outfit[], items: Item[], from: string, to: string) {
  const oMap = new Map(outfits.map((o) => [o.id!, o])), iMap = new Map(items.map((i) => [i.id!, i]))
  const days = calendar.filter((c) => c.date >= from && c.date <= to && oMap.has(c.outfitId))
  const itemN = new Map<number, number>(), colorN = new Map<string, number>(), outfitN = new Map<number, number>(), occN = new Map<string, number>(), hex = new Map<string, string>()
  for (const d of days) {
    const o = oMap.get(d.outfitId)!
    outfitN.set(o.id!, (outfitN.get(o.id!) ?? 0) + 1); if (o.occasion) occN.set(o.occasion, (occN.get(o.occasion) ?? 0) + 1)
    for (const l of o.layers) {
      const it = iMap.get(l.itemId); if (!it) continue
      itemN.set(it.id!, (itemN.get(it.id!) ?? 0) + 1)
      if (it.category !== 'Schmuck') { const n = colorName(it.color); colorN.set(n, (colorN.get(n) ?? 0) + 1); hex.set(n, it.color) } // Metalle verfälschen die Farbstatistik
    }
  }
  const used = new Set(itemN.keys())
  return {
    days: days.length, uniqueOutfits: outfitN.size,
    topOutfit: top(outfitN, 1).map(([id, n]) => ({ outfit: oMap.get(id)!, n }))[0],
    topItems: top(itemN, 5).map(([id, n]) => ({ item: iMap.get(id)!, n })),
    topColors: top(colorN, 4).map(([name, n]) => ({ name, n, hex: hex.get(name)! })),
    topOccasion: top(occN, 1)[0]?.[0], streak: bestStreak(days.map((d) => d.date)),
    unused: items.filter((i) => !i.deletedAt && i.status === 'clean' && !used.has(i.id!) && i.category !== 'Schmuck').slice(0, 6),
  }
}
