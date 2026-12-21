import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Item } from '../lib/db'
import { applyAdj, grayWorld, NO_ADJ, type Adj } from '../lib/adjust'
import { extractColors, resize } from '../lib/image'
import { toast } from '../lib/toast'
import { Chips, Page } from '../components/ui'

const toData = async (b: Blob, w?: number, h?: number) => {
  const bmp = await createImageBitmap(b); const c = document.createElement('canvas'); c.width = w ?? bmp.width; c.height = h ?? bmp.height
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(bmp, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height)
}
const toBlob = (d: ImageData, type: string, q?: number) => { const c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d')!.putImageData(d, 0, 0); return new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('Bild'))), type, q)) }
function rotate(d: ImageData, q: number): ImageData { // q × 90° im Uhrzeigersinn
  const src = document.createElement('canvas'); src.width = d.width; src.height = d.height; src.getContext('2d')!.putImageData(d, 0, 0)
  const sw = q % 2 === 1, c = document.createElement('canvas'); c.width = sw ? d.height : d.width; c.height = sw ? d.width : d.height
  const x = c.getContext('2d', { willReadFrequently: true })!; x.translate(c.width / 2, c.height / 2); x.rotate((q * Math.PI) / 2); x.drawImage(src, -d.width / 2, -d.height / 2)
  return x.getImageData(0, 0, c.width, c.height)
}
const copy = (d: ImageData) => new ImageData(new Uint8ClampedArray(d.data), d.width, d.height)

/** Foto bearbeiten: drehen, Farbe/Wärme, Hintergrund von Hand wegradieren oder zurückholen. */
export default function FotoEditor() {
  const id = Number(useParams().id); const nav = useNavigate(); const item = useLiveQuery(() => db.items.get(id), [id])
  const cv = useRef<HTMLCanvasElement>(null); const cur = useRef<ImageData | undefined>(undefined); const orig = useRef<ImageData | undefined>(undefined); const hist = useRef<{ c: ImageData; o?: ImageData }[]>([]); const last = useRef<[number, number] | undefined>(undefined)
  const [adj, setAdj] = useState<Adj>(NO_ADJ); const [mode, setMode] = useState(['Radieren']); const [size, setSize] = useState(6); const [ready, setReady] = useState(false); const [, bump] = useState(0)
  const dirty = useRef(false)

  const draw = useCallback(() => {
    const c = cv.current, d = cur.current; if (!c || !d) return
    c.width = d.width; c.height = d.height; c.getContext('2d')!.putImageData(new ImageData(applyAdj(d.data, adj), d.width, d.height), 0, 0)
  }, [adj])
  useEffect(() => { void (async () => {
    if (!item || cur.current) return
    cur.current = await toData(item.img); if (item.orig) orig.current = await toData(item.orig, cur.current.width, cur.current.height); setReady(true)
  })() }, [item])
  useEffect(() => { if (ready) draw() }, [ready, draw])

  const snap = (q0 = false) => { hist.current = [...hist.current.slice(-7), { c: copy(cur.current!), o: orig.current && q0 ? copy(orig.current) : undefined }]; dirty.current = true; bump((n) => n + 1) }
  const turn = (q: number) => { snap(true); cur.current = rotate(cur.current!, q); if (orig.current) orig.current = rotate(orig.current, q); draw() }
  const undo = () => { const h = hist.current.pop(); if (!h) return; cur.current = h.c; if (h.o) orig.current = h.o; draw(); bump((n) => n + 1) }
  function stamp(px: number, py: number) {
    const d = cur.current!, o = orig.current, r = (size / 100) * d.width, restore = mode[0] === 'Zurückholen'
    for (let y = Math.max(0, Math.floor(py - r)); y <= Math.min(d.height - 1, Math.ceil(py + r)); y++) for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(d.width - 1, Math.ceil(px + r)); x++) {
      if ((x - px) ** 2 + (y - py) ** 2 > r * r) continue
      const i = (y * d.width + x) * 4
      if (restore) { if (o) { d.data[i] = o.data[i]; d.data[i + 1] = o.data[i + 1]; d.data[i + 2] = o.data[i + 2]; d.data[i + 3] = 255 } } else d.data[i + 3] = 0
    }
  }
  const pos = (e: React.PointerEvent) => { const rc = cv.current!.getBoundingClientRect(); return [((e.clientX - rc.left) * cur.current!.width) / rc.width, ((e.clientY - rc.top) * cur.current!.height) / rc.height] as [number, number] }
  const down = (e: React.PointerEvent) => { if (!cur.current) return; e.currentTarget.setPointerCapture(e.pointerId); snap(); const p = pos(e); last.current = p; stamp(...p); draw() }
  const move = (e: React.PointerEvent) => {
    if (!last.current) return; const p = pos(e), [lx, ly] = last.current, step = Math.max(1, (size / 100) * cur.current!.width / 3), n = Math.ceil(Math.hypot(p[0] - lx, p[1] - ly) / step)
    for (let k = 1; k <= n; k++) stamp(lx + ((p[0] - lx) * k) / n, ly + ((p[1] - ly) * k) / n); last.current = p; draw()
  }
  async function save() {
    const d = cur.current!, out = new ImageData(applyAdj(d.data, adj), d.width, d.height)
    const img = await resize(await toBlob(out, 'image/png'), 900, 'image/png'); const thumb = await resize(img, 320, 'image/webp', 0.8)
    const patch: Partial<Item> = { img, thumb }
    if (adj !== NO_ADJ) { const colors = await extractColors(img); Object.assign(patch, { color: colors[0], colors }) }
    if (orig.current) patch.orig = await toBlob(new ImageData(applyAdj(orig.current.data, adj), orig.current.width, orig.current.height), 'image/jpeg', 0.9)
    await db.items.update(id, patch); toast('Foto gespeichert'); nav(-1)
  }
  const slider = (k: 'warm' | 'bright' | 'sat', label: string, lo: string, hi: string) => (
    <label className="block text-sm mb-2">{label}<div className="flex items-center gap-2 text-[11px] text-muted"><span className="w-12">{lo}</span><input type="range" min={-100} max={100} value={adj[k]} aria-label={label} className="flex-1" onChange={(e) => setAdj({ ...adj, [k]: +e.target.value })} /><span className="w-12 text-right">{hi}</span></div></label>)

  return (
    <Page title="Foto bearbeiten" eyebrow={item?.name} action={<button className="btn" onClick={() => nav(-1)}>Abbrechen</button>}>
      <div className="card checker overflow-hidden mb-4 p-3"><canvas ref={cv} className="w-full block touch-none" aria-label="Foto, mit dem Finger bearbeiten" onPointerDown={down} onPointerMove={move} onPointerUp={() => (last.current = undefined)} onPointerCancel={() => (last.current = undefined)} /></div>
      <Section2 title="Hintergrund von Hand">
        <Chips options={orig.current || !ready ? ['Radieren', 'Zurückholen'] : ['Radieren']} value={mode} onChange={(v) => v[0] && setMode(v)} />
        {ready && !orig.current && <p className="text-xs text-muted mt-1">Zurückholen geht nur bei Fotos, die in dieser Version aufgenommen wurden.</p>}
        <label className="block text-sm mt-2">Pinselgröße<input type="range" min={2} max={20} value={size} aria-label="Pinselgröße" className="w-full" onChange={(e) => setSize(+e.target.value)} /></label>
        <button className="btn mt-2" disabled={!hist.current.length} onClick={undo}>Letzten Strich rückgängig</button>
      </Section2>
      <Section2 title="Drehen">
        <div className="grid grid-cols-3 gap-2"><button className="btn" onClick={() => turn(3)}>↺ 90°</button><button className="btn" onClick={() => turn(2)}>180°</button><button className="btn" onClick={() => turn(1)}>↻ 90°</button></div>
      </Section2>
      <Section2 title="Farbe">
        {slider('warm', 'Wärme', 'kühler', 'wärmer')}{slider('bright', 'Helligkeit', 'dunkler', 'heller')}{slider('sat', 'Sättigung', 'blasser', 'kräftiger')}
        <div className="flex gap-2"><button className="btn flex-1" onClick={() => cur.current && setAdj({ ...adj, wb: grayWorld(cur.current.data) })}>Auto-Weißabgleich</button><button className="btn flex-1" onClick={() => setAdj(NO_ADJ)}>Zurücksetzen</button></div>
        <p className="text-xs text-muted mt-1">Gegen warmes Zimmerlicht: erst „Auto-Weißabgleich“, dann mit „Wärme“ feinjustieren.</p>
      </Section2>
      <button className="btn btn-primary w-full mt-4" disabled={!ready} onClick={() => void save()}>Speichern</button>
    </Page>
  )
}
const Section2 = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="mb-5"><h2 className="label mb-2">{title}</h2>{children}</section>
