import Dexie, { type Table } from 'dexie'

export type Status = 'clean' | 'laundry' | 'repair' | 'lent' | 'sold' | 'broken' | 'lost'
export interface Item {
  id?: number; name: string; category: string; sub?: string; brand?: string; size?: string
  color: string; colors: string[]; pattern: string; material?: string
  seasons: string[]; occasions: string[]; fit: string
  boughtAt?: string; price?: number; shop?: string; care?: string; condition: string; notes?: string
  tags: string[]; fav: boolean; status: Status; wornCount: number; lastWorn?: number
  lentTo?: string; lentAt?: number // Ausleih-Tracker
  pairedWith?: number[] // Schmuck: gehört zusammen (z. B. Anhänger ↔ Kette)
  img: Blob; thumb: Blob; orig?: Blob /* Foto vor dem Freistellen, gleicher Ausschnitt (für Zurückholen) */; createdAt: number; deletedAt?: number
}
export interface Layer { itemId: number; x: number; y: number; s: number; r: number } // x,y in % (Mitte), s = Breite in % der Fläche
export interface Outfit {
  id?: number; name: string; occasion?: string; season?: string; mood?: string; tags: string[]
  fav: boolean; notes?: string; layers: Layer[]; createdAt: number
}
export interface Wish { id?: number; name: string; category?: string; price?: number; link?: string; priority: number; color?: string; img?: Blob; brand?: string; parcel?: string; state?: 'keep' | 'maybe' | 'drop' }
export interface View { id?: number; itemId: number; label: string; img: Blob }
export interface Inspo { id?: number; img: Blob; colors: string[]; tags: string[]; board?: string; createdAt: number }
export interface SavedPalette { id?: number; name: string; colors: string[] }
export interface Setting { key: string; value: unknown }

class WardrobeDB extends Dexie {
  items!: Table<Item, number>
  outfits!: Table<Outfit, number>
  calendar!: Table<{ date: string; outfitId: number }, string>
  wishlist!: Table<Wish, number>
  inspirations!: Table<Inspo, number>
  palettes!: Table<SavedPalette, number>
  settings!: Table<Setting, string>
  views!: Table<View, number>
  constructor() {
    super('wardrobe')
    this.version(1).stores({
      items: '++id, category, color, fav, status, deletedAt, createdAt',
      outfits: '++id, fav, createdAt',
      calendar: 'date, outfitId',
      wishlist: '++id, priority',
      inspirations: '++id, board, createdAt',
      palettes: '++id',
      settings: 'key',
    })
    this.version(2).stores({ views: '++id, itemId' })
  }
}
export const db = new WardrobeDB()

export const getSetting = async <T,>(key: string, def: T) => ((await db.settings.get(key))?.value as T) ?? def
export const setSetting = (key: string, value: unknown) => db.settings.put({ key, value })

const DAY = 864e5
export async function purgeTrash() {
  const cutoff = Date.now() - 30 * DAY
  await db.items.where('deletedAt').below(cutoff).delete()
}

/** Gesamte Daten als JSON (Blobs als Data-URL). */
const b2d = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(b) })
const d2b = async (u: string) => (await fetch(u)).blob()
const BLOBS = ['img', 'thumb', 'orig']
export async function exportAll(): Promise<Blob> {
  const out: Record<string, unknown[]> = {}
  for (const tbl of db.tables) {
    // Der API-Key gehört nie in eine Sicherungsdatei; das Puppenfoto (Blob) wird nicht mitgesichert.
    const rows = (await tbl.toArray()).filter((r) => !(tbl.name === 'settings' && ['apiKey', 'doll'].includes(r.key)))
    out[tbl.name] = await Promise.all(rows.map(async (row) => {
      for (const k of BLOBS) if (row[k] instanceof Blob) row[k] = { __blob: await b2d(row[k]) }
      return row
    }))
  }
  return new Blob([JSON.stringify({ app: 'wardrobe', version: 1, data: out })], { type: 'application/json' })
}
export async function importAll(file: File) {
  const j = JSON.parse(await file.text())
  if (j.app !== 'wardrobe') throw new Error('Keine Wardrobe-Sicherung')
  for (const tbl of db.tables) {
    const rows = j.data[tbl.name] ?? []
    for (const row of rows) for (const k of BLOBS) if (row[k]?.__blob) row[k] = await d2b(row[k].__blob)
    const keep = tbl.name === 'settings' ? await Promise.all([tbl.get('apiKey'), tbl.get('doll')]) : []
    await tbl.clear(); await tbl.bulkAdd(rows); for (const k of keep) if (k) await tbl.put(k)
  }
  await setSetting('lastBackup', Date.now())
}
export const wipeAll = () => Promise.all(db.tables.map((t) => t.clear()))
