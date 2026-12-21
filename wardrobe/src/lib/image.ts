import { useEffect, useState } from 'react'
import { dominantColors } from './color'
import { squareAround, subjectBox } from './crop'
import { refineAlpha } from './matte'
import { getSetting } from './db'

export async function resize(src: Blob, max: number, type = 'image/webp', q = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(src, { imageOrientation: 'from-image' } as ImageBitmapOptions)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht verkleinert werden'))), type, q))
}

/** Hintergrund lokal entfernen. Lädt Modell beim ersten Mal (Internet nötig); bei Fehler wird das Original behalten. */
export async function removeBg(src: Blob): Promise<{ blob: Blob; ok: boolean }> {
  try {
    const { removeBackground } = await import('@imgly/background-removal')
    // Standard: großes Modell (genauer, ~170 MB einmalig). In den Einstellungen abschaltbar.
    const high = await getSetting<boolean>('bgHigh', true)
    const cut = await removeBackground(src, { model: high ? 'isnet' : 'isnet_fp16' })
    return { blob: await cleanMask(cut), ok: true }
  } catch (e) {
    console.warn('Hintergrundentfernung fehlgeschlagen', e)
    return { blob: src, ok: false }
  }
}

/** Räumt die Maske auf (Fusseln, Saum), siehe matte.ts. */
async function cleanMask(b: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(b); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(bmp, 0, 0)
  const d = x.getImageData(0, 0, c.width, c.height); refineAlpha(d.data, c.width, c.height); x.putImageData(d, 0, 0)
  return new Promise((res, rej) => c.toBlob((o) => (o ? res(o) : rej(new Error('Maske'))), 'image/png'))
}

export async function extractColors(src: Blob, k = 3): Promise<string[]> {
  const bmp = await createImageBitmap(src)
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(bmp, 0, 0, 64, 64)
  return dominantColors(x.getImageData(0, 0, 64, 64).data, k)
}

/** Schneidet eng um das Motiv zu und legt es mittig in ein Quadrat (mit etwas Rand). Ohne erkennbares Motiv bleibt das Bild unverändert. */
export async function cropToSubject(src: Blob, mode: 'alpha' | 'corner', also?: Blob): Promise<{ blob: Blob; cropped: boolean; alsoBlob?: Blob }> {
  const bmp = await createImageBitmap(src)
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(bmp, 0, 0)
  const box = subjectBox(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, mode)
  if (!box) return { blob: src, cropped: false }
  const sq = squareAround(box), side = Math.min(900, sq.w)
  const out = document.createElement('canvas'); out.width = out.height = side
  const o = out.getContext('2d')!
  if (mode === 'corner') { const [r, g, b] = x.getImageData(0, 0, 1, 1).data; o.fillStyle = `rgb(${r},${g},${b})`; o.fillRect(0, 0, side, side) } // Rand in Hintergrundfarbe
  o.drawImage(bmp, sq.x, sq.y, sq.w, sq.h, 0, 0, side, side)
  let alsoBlob: Blob | undefined
  if (also) { // gleicher Ausschnitt aus dem unfreigestellten Foto (für „Zurückholen“ im Editor)
    const ob = await createImageBitmap(also); const oc = document.createElement('canvas'); oc.width = oc.height = side; const ox = oc.getContext('2d')!
    ox.fillStyle = '#fff'; ox.fillRect(0, 0, side, side); ox.drawImage(ob, sq.x, sq.y, sq.w, sq.h, 0, 0, side, side)
    alsoBlob = await new Promise<Blob>((res, rej) => oc.toBlob((bb) => (bb ? res(bb) : rej(new Error('Zuschnitt'))), 'image/jpeg', 0.9))
  }
  return { blob: await new Promise((res, rej) => out.toBlob((bb) => (bb ? res(bb) : rej(new Error('Zuschnitt fehlgeschlagen'))), 'image/png')), cropped: true, alsoBlob }
}

/** Freistellen + Zuschnitt. `ok` ist false, wenn das Freistellen scheiterte (dann Zuschnitt nach Hintergrundfarbe). */
export async function cutout(src: Blob, doRemoveBg: boolean): Promise<{ blob: Blob; ok: boolean; cropped: boolean; orig?: Blob }> {
  const r = doRemoveBg ? await removeBg(src) : { blob: src, ok: true }
  const c = await cropToSubject(r.blob, doRemoveBg && r.ok ? 'alpha' : 'corner', doRemoveBg && r.ok ? src : undefined)
  return { blob: c.blob, ok: r.ok, cropped: c.cropped, orig: c.alsoBlob }
}

/** Verarbeitet ein Foto zu {img, thumb, color(s)}. */
export async function processPhoto(file: Blob, doRemoveBg: boolean) {
  const small = await resize(file, 1200, 'image/png')
  const r = await cutout(small, doRemoveBg)
  const img = await resize(r.blob, 900, 'image/png')
  const colors = await extractColors(img)
  return { img, thumb: await resize(img, 320, 'image/webp', 0.8), colors, bgFailed: doRemoveBg && !r.ok, cropped: r.cropped, orig: r.orig && (await resize(r.orig, 900, 'image/jpeg', 0.88)) }
}

export function useBlobUrl(b?: Blob) {
  const [u, setU] = useState<string>()
  useEffect(() => { if (!b) return setU(undefined); const x = URL.createObjectURL(b); setU(x); return () => URL.revokeObjectURL(x) }, [b])
  return u
}
