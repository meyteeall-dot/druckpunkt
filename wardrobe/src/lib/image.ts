import { useEffect, useState } from 'react'
import { dominantColors } from './color'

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
    return { blob: await removeBackground(src), ok: true }
  } catch (e) {
    console.warn('Hintergrundentfernung fehlgeschlagen', e)
    return { blob: src, ok: false }
  }
}

export async function extractColors(src: Blob, k = 3): Promise<string[]> {
  const bmp = await createImageBitmap(src)
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(bmp, 0, 0, 64, 64)
  return dominantColors(x.getImageData(0, 0, 64, 64).data, k)
}

/** Verarbeitet ein Foto zu {img, thumb, color(s)}. */
export async function processPhoto(file: Blob, doRemoveBg: boolean) {
  const small = await resize(file, 1200, 'image/png')
  const r = doRemoveBg ? await removeBg(small) : { blob: small, ok: true }
  const img = await resize(r.blob, 900, 'image/png')
  const colors = await extractColors(img)
  return { img, thumb: await resize(img, 320, 'image/webp', 0.8), colors, bgFailed: doRemoveBg && !r.ok }
}

export function useBlobUrl(b?: Blob) {
  const [u, setU] = useState<string>()
  useEffect(() => { if (!b) return setU(undefined); const x = URL.createObjectURL(b); setU(x); return () => URL.revokeObjectURL(x) }, [b])
  return u
}
