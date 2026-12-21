import type { Item, Wish } from './db'
import { colorDistance, harmonyScore } from './color'
import { slotOf, type Slot } from './outfit'

const usable = (i: Pick<Item, 'status' | 'deletedAt'>) => i.status === 'clean' && !i.deletedAt
type Mini = Pick<Item, 'category' | 'color' | 'status' | 'deletedAt'>

/** Anzahl harmonischer Kombinationen (Oberteil × Unten × Schuhe, plus Kleid × Schuhe). Zählt je Farbe, nicht je Teil, damit es auch bei 500 Teilen schnell bleibt. */
export function comboCount(items: Mini[]): number {
  const group = (slot: Slot) => { const m = new Map<string, number>(); for (const i of items) if (usable(i) && slotOf(i.category) === slot) m.set(i.color, (m.get(i.color) ?? 0) + 1); return [...m] }
  const tops = group('Oberteil'), bots = group('Unten'), shoes = group('Schuhe'), dress = group('Kleid')
  let n = 0
  const sh = shoes.length ? shoes : [['', 1] as [string, number]]
  for (const [t, tn] of tops) for (const [b, bn] of bots) for (const [s, sn] of sh) {
    if (harmonyScore([t, b, ...(s ? [s] : [])]).score >= 75) n += tn * bn * sn
  }
  for (const [d, dn] of dress) for (const [s, sn] of sh) if (!s || harmonyScore([d, s]).score >= 75) n += dn * sn
  return n
}

export const BASICS: { name: string; category: string; color: string; why: string }[] = [
  { name: 'Weißes Basic-Shirt', category: 'Oberteil', color: '#f8f8f6', why: 'Passt zu fast allem und hellt jeden Look auf.' },
  { name: 'Schwarzes Basic-Oberteil', category: 'Oberteil', color: '#151515', why: 'Zeitlos, elegant und leicht zu kombinieren.' },
  { name: 'Marineblauer Pullover', category: 'Oberteil', color: '#101a3f', why: 'Die weichere Alternative zu Schwarz.' },
  { name: 'Schwarze Hose', category: 'Hose', color: '#151515', why: 'Brücke zwischen Alltag und Büro.' },
  { name: 'Blaue Jeans', category: 'Hose', color: '#4a6a94', why: 'Der Klassiker für entspannte Looks.' },
  { name: 'Beige Chino', category: 'Hose', color: '#d9c7a3', why: 'Hell, freundlich und business-tauglich.' },
  { name: 'Weiße Sneaker', category: 'Schuhe', color: '#f2f2ee', why: 'Frischer Abschluss für Casual-Looks.' },
  { name: 'Schwarze Schuhe', category: 'Schuhe', color: '#1a1512', why: 'Für Anlässe, bei denen es etwas mehr sein darf.' },
  { name: 'Schwarzer Blazer', category: 'Jacke', color: '#151515', why: 'Macht aus Jeans und Shirt einen Look.' },
  { name: 'Camel Mantel', category: 'Jacke', color: '#b58a52', why: 'Warm, neutral, passt zu Dunkelblau, Schwarz und Grau.' },
  { name: 'Kleines Schwarzes', category: 'Kleid', color: '#151515', why: 'Ein Kleid für fast jeden Anlass, mit Schuhen und Jacke variierbar.' },
  { name: 'Dunkle Jeans', category: 'Hose', color: '#1b2a5c', why: 'Eleganter als Hellblau, passt auch ins Büro.' },
  { name: 'Beiger Trenchcoat', category: 'Jacke', color: '#d9c7a3', why: 'Der Übergangsmantel, der zu allem passt.' },
  { name: 'Brauner Gürtel', category: 'Accessoires', color: '#6b4528', why: 'Kleines Detail, das Looks vollendet.' },
]

export interface Gap { name: string; why: string; category: string; color: string; gain: number }
/** Fehlende Basics mit dem Zuwachs an Kombinationen, den sie bringen würden. */
export function gaps(items: Item[]): Gap[] {
  const base = comboCount(items)
  return BASICS.filter((b) => !items.some((i) => !i.deletedAt && slotOf(i.category) === slotOf(b.category) && colorDistance(i.color, b.color) < 70))
    .map((b) => ({ ...b, gain: comboCount([...items, { category: b.category, color: b.color, status: 'clean' }]) - base }))
    .sort((a, b) => b.gain - a.gain)
}

const COMPLEMENT: Record<Slot, Slot[]> = { Oberteil: ['Unten'], Unten: ['Oberteil'], Kleid: ['Schuhe', 'Jacke'], Jacke: ['Oberteil', 'Unten'], Schuhe: ['Oberteil', 'Unten'], Schmuck: ['Oberteil'], Extras: ['Oberteil'] }
export function wishMatch(w: Pick<Wish, 'color'> & { category?: string }, items: Item[]) {
  if (!w.color) return { fits: 0, with: [] as Item[], similar: undefined as Item | undefined }
  const slot = slotOf(w.category ?? 'Oberteil')
  const act = items.filter((i) => !i.deletedAt)
  const list = act.filter((i) => COMPLEMENT[slot].includes(slotOf(i.category)) && harmonyScore([w.color!, i.color]).score >= 80)
  return {
    fits: list.length, with: list,
    similar: act.find((i) => slotOf(i.category) === slot && colorDistance(i.color, w.color!) < 60),
  }
}

/** Wählt n Teile für eine Kapselgarderobe: Anteile je Slot, Neutrale und Vielgetragene zuerst. */
export function capsulePick(items: Item[], n: number): Item[] {
  const quota: [Slot, number][] = [['Oberteil', .34], ['Unten', .24], ['Schuhe', .14], ['Jacke', .12], ['Kleid', .06], ['Extras', .10]]
  const neutral = (i: Item) => (colorDistance(i.color, '#808080') < 120 ? 1 : 0)
  const act = items.filter(usable)
  const pick = quota.flatMap(([s, q]) => act.filter((i) => slotOf(i.category) === s).sort((a, b) => neutral(b) - neutral(a) || b.wornCount - a.wornCount).slice(0, Math.max(1, Math.round(n * q))))
  return pick.slice(0, n)
}

/** Sachlicher Nachhaltigkeits-Score aus Tragehäufigkeit und Secondhand-Anteil. */
export function sustainability(items: Item[]) {
  const act = items.filter((i) => !i.deletedAt)
  if (!act.length) return { score: 0, avgWorn: 0, share5: 0, secondhand: 0 }
  const avgWorn = act.reduce((s, i) => s + i.wornCount, 0) / act.length
  const share5 = act.filter((i) => i.wornCount >= 5).length / act.length
  const secondhand = act.filter((i) => /second|vinted|flohmarkt|kleinanzeigen|trödel/i.test(`${i.shop ?? ''} ${i.tags.join(' ')}`)).length / act.length
  return { score: Math.round((0.5 * Math.min(1, avgWorn / 20) + 0.3 * share5 + 0.2 * Math.min(1, secondhand * 3)) * 100), avgWorn, share5, secondhand }
}

/** Preisvorschlag für Verkauf: Anteil vom Neupreis nach Zustand. */
export const resalePrice = (price: number | undefined, condition: string) =>
  price ? Math.max(3, Math.round(price * ({ neu: 0.7, 'sehr gut': 0.5, gut: 0.35, gebraucht: 0.2 }[condition] ?? 0.3))) : undefined

export function sellText(i: Item, price?: number): string {
  const parts = [`${i.name}${i.brand ? ` von ${i.brand}` : ''}`, i.size ? `Größe ${i.size}` : '', `Zustand: ${i.condition}`, i.material ? `Material: ${i.material}` : '', i.pattern !== 'uni' ? `Muster: ${i.pattern}` : '', i.care ? `Pflege: ${i.care}` : '']
  return `${parts.filter(Boolean).join(' · ')}\n\n${i.notes ? i.notes + '\n\n' : ''}${price ? `Preis: ${price} € (VB)\n` : ''}Aus tierfreiem Nichtraucherhaushalt. Versand möglich, Abholung gern. Bei Fragen einfach melden!`
}

/** Kaufberatung ohne KI: Passform zum Schrank, Doppelung, Preis pro Tragen, Budget. `budget` = was du für dieses Teil ausgeben willst. */
export function buyAdvice(w: Pick<Wish, 'color' | 'price'> & { category?: string }, items: Item[], budget?: number): { verdict: 'yes' | 'maybe' | 'no'; lines: string[] } {
  const m = wishMatch(w, items); const lines: string[] = []; let score = 0
  if (m.similar) { lines.push(`Etwas Ähnliches hast du schon: ${m.similar.name}.`); score -= 2 }
  if (w.color) { lines.push(m.fits >= 5 ? `Passt farblich zu ${m.fits} deiner Teile.` : m.fits ? `Passt nur zu ${m.fits} deiner Teile.` : 'Passt farblich zu fast nichts im Schrank.'); score += m.fits >= 5 ? 2 : m.fits ? 0 : -2 }
  if (w.price) {
    const per = w.price / Math.max(10, Math.min(60, m.fits * 4)); lines.push(`Etwa ${per.toFixed(2).replace('.', ',')} € pro Tragen bei ${Math.max(10, Math.min(60, m.fits * 4))} Einsätzen.`)
    if (budget) { const r = w.price / budget; lines.push(r <= 0.6 ? 'Gut im Budget.' : r <= 1 ? 'Kratzt am Budget.' : 'Über deinem Budget.'); score += r <= 0.6 ? 1 : r <= 1 ? 0 : -2 }
  }
  return { verdict: score >= 2 ? 'yes' : score >= 0 ? 'maybe' : 'no', lines }
}
