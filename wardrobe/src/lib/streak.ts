export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Tage in Folge mit eingetragenem Outfit, endend heute (oder gestern, damit der Streak nicht um Mitternacht abreißt). */
export function streak(dates: string[], today = new Date()): number {
  const set = new Set(dates); const d = new Date(today)
  if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export interface BadgeState { items: number; outfits: number; streak: number; wears: number; bestStreak: number }
export const BADGES: { id: string; name: string; hint: string; ok: (s: BadgeState) => boolean }[] = [
  { id: 'start', name: 'Erstes Teil', hint: '1 Teil im Schrank', ok: (s) => s.items >= 1 },
  { id: 'zehn', name: 'Kleiner Fundus', hint: '10 Teile', ok: (s) => s.items >= 10 },
  { id: 'dreissig', name: 'Voller Schrank', hint: '30 Teile', ok: (s) => s.items >= 30 },
  { id: 'outfit', name: 'Stylist', hint: 'Erstes Outfit gespeichert', ok: (s) => s.outfits >= 1 },
  { id: 'zehnOutfits', name: 'Lookbook', hint: '10 Outfits', ok: (s) => s.outfits >= 10 },
  { id: 'streak3', name: 'Dranbleiber', hint: '3 Tage in Folge', ok: (s) => s.bestStreak >= 3 },
  { id: 'streak7', name: 'Wochenheld', hint: '7 Tage in Folge', ok: (s) => s.bestStreak >= 7 },
  { id: 'wears50', name: 'Vielträger', hint: '50× Teile getragen', ok: (s) => s.wears >= 50 },
]
/** Längste Serie aller Zeiten aus den Kalendertagen. */
export function bestStreak(dates: string[]): number {
  const s = [...new Set(dates)].sort(); let best = 0, cur = 0, prev: Date | undefined
  for (const k of s) {
    const d = new Date(k + 'T12:00:00')
    cur = prev && Math.round((+d - +prev) / 864e5) === 1 ? cur + 1 : 1
    best = Math.max(best, cur); prev = d
  }
  return best
}
