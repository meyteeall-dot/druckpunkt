import type { Item } from './db'

export const STORED = 'Eingelagert'
const SEASONS = ['Winter', 'Frühling', 'Sommer', 'Herbst'] as const
export const seasonOf = (d = new Date()) => (['Winter', 'Winter', 'Frühling', 'Frühling', 'Frühling', 'Sommer', 'Sommer', 'Sommer', 'Herbst', 'Herbst', 'Herbst', 'Winter'] as const)[d.getMonth()]
export const nextSeason = (s: string) => SEASONS[(SEASONS.indexOf(s as (typeof SEASONS)[number]) + 1) % 4]
/** Schlüssel für „diese Saison wurde schon erinnert“, Winter zählt über den Jahreswechsel zum Vorjahr. */
export const seasonKey = (d = new Date()) => `${d.getMonth() === 0 || d.getMonth() === 1 ? d.getFullYear() - 1 : d.getFullYear()}-${seasonOf(d)}`

/** Was jetzt eingelagert und was rausgeholt werden sollte. Ganzjahres-Teile (keine oder alle Jahreszeiten) bleiben immer draußen. */
export function rotation(items: Item[], season: string) {
  const act = items.filter((i) => !i.deletedAt)
  const inSeason = (i: Item) => !i.seasons.length || i.seasons.includes(season)
  return { pack: act.filter((i) => !inSeason(i) && !i.tags.includes(STORED)), unpack: act.filter((i) => inSeason(i) && i.tags.includes(STORED)) }
}
/** In dieser Saison tragbar, aber seit `days` Tagen nicht getragen. */
export const dusty = (items: Item[], season: string, days = 120, now = Date.now()) =>
  items.filter((i) => !i.deletedAt && i.status === 'clean' && !i.tags.includes(STORED) && (!i.seasons.length || i.seasons.includes(season)) && i.category !== 'Schmuck' && (!i.lastWorn || now - i.lastWorn > days * 864e5))
