import { db, type Item } from './db'
import { processPhoto } from './image'
import { ask, ITEM_SYSTEM, parseItemJson, toJpegBase64 } from './ai'

/** Foto → freigestelltes, zugeschnittenes Teil im Schrank (optional von der KI ausgefüllt). Gemeinsamer Weg für Galerie-Import und Auto-Scan. */
export async function addPhotoItem(file: Blob, o: { rmBg: boolean; ai: boolean; category?: string }) {
  const p = await processPhoto(file, o.rmBg)
  let extra: Partial<Item> = {}, aiFailed = false
  if (o.ai) {
    try { extra = parseItemJson((await ask(ITEM_SYSTEM, [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toJpegBase64(p.img, 512) } }, { type: 'text', text: 'Analysiere dieses Teil.' }] }], 400)).text) ?? {} } catch { aiFailed = true }
  }
  const id = await db.items.add({
    name: 'Neues Teil', color: p.colors[0], colors: p.colors, pattern: 'uni',
    seasons: [], occasions: [], fit: 'regular', condition: 'gut', fav: false, status: 'clean', wornCount: 0,
    img: p.img, thumb: p.thumb, orig: p.orig, createdAt: Date.now(), ...extra,
    category: o.category ?? extra.category ?? 'Oberteil', // gewählter Bereich schlägt die KI
    tags: Object.keys(extra).length ? ['KI-erkannt'] : [], // Kennzeichnung: bitte kurz prüfen
  })
  return { id, bgFailed: p.bgFailed, aiFailed }
}
