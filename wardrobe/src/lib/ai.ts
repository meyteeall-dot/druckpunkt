import { getSetting } from './db'
import { resize } from './image'
import { t } from '../i18n/de'
import type { Item } from './db'

export interface Usage { input: number; output: number }
export type Content = string | ({ type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: 'image/jpeg'; data: string } })[]
export interface Msg { role: 'user' | 'assistant'; content: Content }

export const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5']

/** Grobe Schätzung vor dem Senden: ~4 Zeichen pro Token, ~1000 Token pro verkleinertem Bild. */
export function estimateTokens(system: string, msgs: Msg[]): number {
  let n = system.length / 4
  for (const m of msgs) {
    if (typeof m.content === 'string') n += m.content.length / 4
    else for (const c of m.content) n += c.type === 'text' ? c.text.length / 4 : 1000
  }
  return Math.round(n)
}

export async function toJpegBase64(blob: Blob, max = 768): Promise<string> {
  const j = await resize(blob, max, 'image/jpeg', 0.8)
  const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(j) })
  return url.split(',')[1]
}

export async function aiReady() {
  return !!(await getSetting<string>('apiKey', '')) && (await getSetting<boolean>('aiConsent', false))
}

export async function ask(system: string, messages: Msg[], maxTokens = 800): Promise<{ text: string; usage: Usage }> {
  const key = await getSetting<string>('apiKey', '')
  if (!key || !(await getSetting<boolean>('aiConsent', false))) throw new Error('KI ist nicht aktiviert (Profil → KI).')
  let r: Response
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: await getSetting('aiModel', MODELS[0]), max_tokens: maxTokens, system, messages }),
    })
  } catch { throw new Error('Keine Verbindung. Die KI braucht Internet.') }
  if (r.status === 401) throw new Error('Der API-Key wurde abgelehnt. Prüfe ihn im Profil.')
  if (r.status === 429) throw new Error('Zu viele Anfragen oder Limit erreicht. Warte kurz.')
  if (!r.ok) throw new Error(`KI-Fehler (${r.status}).`)
  const j = await r.json()
  return { text: (j.content ?? []).map((c: { text?: string }) => c.text ?? '').join(''), usage: { input: j.usage?.input_tokens ?? 0, output: j.usage?.output_tokens ?? 0 } }
}

// ---- Antworten auslesen (rein, getestet) ----
const pickOne = (v: unknown, list: readonly string[]) => (typeof v === 'string' ? list.find((x) => x.toLowerCase() === v.toLowerCase()) : undefined)
const pickMany = (v: unknown, list: readonly string[]) => (Array.isArray(v) ? v.map((x) => pickOne(x, list)).filter((x): x is string => !!x) : [])

/** Nimmt nur gültige Werte aus der KI-Antwort; alles andere wird verworfen. */
export function parseItemJson(text: string): Partial<Item> | undefined {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return
  let j: Record<string, unknown>
  try { j = JSON.parse(m[0]) } catch { return }
  const out: Partial<Item> = {}
  if (typeof j.name === 'string' && j.name.trim()) out.name = j.name.trim().slice(0, 60)
  const cat = pickOne(j.category, t.categories); if (cat) out.category = cat
  const pat = pickOne(j.pattern, t.patterns); if (pat) out.pattern = pat
  const fit = pickOne(j.fit, t.fits); if (fit) out.fit = fit
  if (typeof j.material === 'string') out.material = j.material.slice(0, 40)
  if (typeof j.sub === 'string') out.sub = j.sub.slice(0, 40)
  const se = pickMany(j.seasons, t.seasons); if (se.length) out.seasons = se
  const oc = pickMany(j.occasions, t.occasions); if (oc.length) out.occasions = oc
  return Object.keys(out).length ? out : undefined
}

/** Zeile „OUTFIT: 3, 7, 12“ → nur Ids, die es im Schrank gibt. */
export function parseOutfitIds(text: string, valid: Set<number>): number[] {
  const m = text.match(/^\s*OUTFIT:\s*([\d,\s]+)$/m)
  return m ? [...new Set(m[1].split(',').map((s) => Number(s.trim())).filter((n) => valid.has(n)))] : []
}

/** Kompakte Schrankliste als Text (keine Fotos). */
export const wardrobeText = (items: Item[]) =>
  items.filter((i) => i.status === 'clean').map((i) => `${i.id}|${i.name}|${i.category}|${i.color}|${i.seasons.join('/')}|${i.occasions.join('/')}`).join('\n')

export const STYLIST_SYSTEM = (items: Item[], name: string, styles: string[]) =>
  `Du bist ein freundlicher, ehrlicher Stylist. Antworte auf Deutsch, kurz und konkret.${name ? ` Die Person heißt ${name}.` : ''}${styles.length ? ` Bevorzugte Stile: ${styles.join(', ')}.` : ''}
Der Schrank (Format id|Name|Kategorie|Hex|Jahreszeiten|Anlässe), nur saubere Teile:
${wardrobeText(items)}
Regeln: Empfiehl nur Teile aus dieser Liste und nenne sie beim Namen. Wenn du ein Outfit vorschlägst, schließe mit einer eigenen letzten Zeile im Format "OUTFIT: id,id,id" (nur Ids aus der Liste). Wenn nichts passt, sag das und nenne, was fehlt.`

export const ITEM_SYSTEM = `Du analysierst ein Foto eines Kleidungsstücks. Antworte NUR mit JSON: {"name": kurzer deutscher Name, "category": eine aus [${t.categories.join(', ')}], "sub": Unterkategorie (z. B. Chino, Blazer; bei Schmuck genau eine aus [Kette, Anhänger, Ring, Ohrringe, Armband, Uhr, Brosche]), "pattern": eine aus [${t.patterns.join(', ')}], "material": Vermutung oder "", "fit": eine aus [${t.fits.join(', ')}], "seasons": Liste aus [${t.seasons.join(', ')}], "occasions": Liste aus [${t.occasions.join(', ')}]}`
export const FEEDBACK_SYSTEM = 'Du bist ein ehrlicher, freundlicher Stylist. Du siehst ein Foto einer Person im Outfit. Gib auf Deutsch 3 bis 5 kurze, konkrete Tipps zu Passform, Proportionen, Farben und Accessoires. Beginne mit dem, was gut funktioniert. Keine Bewertung des Körpers, nur der Kleidung.'
