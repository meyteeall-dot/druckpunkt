import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { t } from '../i18n/de'
import { db, type Item } from '../lib/db'
import { useItems } from '../lib/hooks'
import { processPhoto } from '../lib/image'
import { colorName } from '../lib/color'
import { Chips, Page, Swatch, Thumb } from '../components/ui'

const SORTS = ['Neueste', 'Meistgetragen', 'Seltenst getragen', 'Name']
const DAY = 864e5

export default function Closet() {
  const items = useItems()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string[]>([])
  const [season, setSeason] = useState<string[]>([])
  const [occ, setOcc] = useState<string[]>([])
  const [status, setStatus] = useState<string[]>([])
  const [fav, setFav] = useState(false)
  const [stale, setStale] = useState(false)
  const [color, setColor] = useState<string>()
  const [sort, setSort] = useState<string[]>(['Neueste'])
  const [open, setOpen] = useState(false)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState<string>()
  const [rmBg, setRmBg] = useState(true)
  const [msg, setMsg] = useState<string>()
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const r = (items ?? []).filter((i) =>
      (!cat[0] || i.category === cat[0]) && (!season[0] || i.seasons.includes(season[0])) && (!occ[0] || i.occasions.includes(occ[0])) &&
      (!status[0] || i.status === Object.keys(t.statuses).find((k) => t.statuses[k] === status[0])) && (!fav || i.fav) &&
      (!stale || !i.lastWorn || Date.now() - i.lastWorn > 90 * DAY) && (!color || i.colors.includes(color)) &&
      (!s || [i.name, i.brand, ...i.tags, colorName(i.color)].join(' ').toLowerCase().includes(s)))
    const by: Record<string, (a: Item, b: Item) => number> = {
      Neueste: (a, b) => b.createdAt - a.createdAt, Meistgetragen: (a, b) => b.wornCount - a.wornCount,
      'Seltenst getragen': (a, b) => a.wornCount - b.wornCount, Name: (a, b) => a.name.localeCompare(b.name, 'de'),
    }
    return r.sort(by[sort[0] ?? 'Neueste'])
  }, [items, q, cat, season, occ, status, fav, stale, color, sort])

  const colors = useMemo(() => [...new Set((items ?? []).map((i) => i.color))], [items])

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    const ids: number[] = []; let failed = 0
    for (const [n, f] of [...files].entries()) {
      setBusy(`Foto ${n + 1} von ${files.length} wird verarbeitet …`)
      try {
        const p = await processPhoto(f, rmBg)
        if (p.bgFailed) failed++
        ids.push(await db.items.add({
          name: 'Neues Teil', category: cat[0] ?? 'Oberteil', color: p.colors[0], colors: p.colors, pattern: 'uni',
          seasons: [], occasions: [], fit: 'regular', condition: 'gut', tags: [], fav: false, status: 'clean', wornCount: 0,
          img: p.img, thumb: p.thumb, createdAt: Date.now(),
        }))
      } catch (e) { setMsg('Ein Foto konnte nicht gespeichert werden (Speicher voll oder Bild defekt).'); console.error(e) }
    }
    setBusy(undefined)
    if (failed) setMsg(`Hintergrund konnte bei ${failed} Foto(s) nicht entfernt werden (Modell lädt beim ersten Mal aus dem Netz). Originalfoto wurde behalten.`)
    if (ids.length === 1) nav(`/item/${ids[0]}`)
  }

  return (
    <Page title="Schrank" action={<button className="btn btn-primary" onClick={() => setOpen(!open)} aria-expanded={open}>+ Teil</button>}>
      {open && (
        <div className="rounded-2xl border border-line bg-card p-4 mb-5 space-y-3 pop">
          <div className="grid grid-cols-2 gap-3">
            <button className="btn" onClick={() => camRef.current?.click()}>Kamera</button>
            <button className="btn" onClick={() => galRef.current?.click()}>Galerie (mehrere)</button>
          </div>
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-5" checked={rmBg} onChange={(e) => setRmBg(e.target.checked)} />Hintergrund automatisch entfernen</label>
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
          <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
        </div>
      )}
      {busy && <p role="status" className="rounded-xl bg-accent/15 p-3 text-sm mb-4">{busy}</p>}
      {msg && <p role="alert" className="rounded-xl bg-accent/15 p-3 text-sm mb-4" onClick={() => setMsg(undefined)}>{msg}</p>}
      <input className="field mb-3" type="search" placeholder="Suchen: Name, Marke, Farbe …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Suche" />
      <div className="space-y-2 mb-4">
        <Chips options={t.categories} value={cat} onChange={setCat} />
        <div className="flex gap-2"><button className="chip" aria-expanded={more} onClick={() => setMore(!more)}>Filter & Sortierung {more ? '▴' : '▾'}</button><button className="chip" aria-pressed={fav} onClick={() => setFav(!fav)}>★ Favoriten</button></div>
        {more && <div className="space-y-2 pop">
        <Chips options={t.seasons} value={season} onChange={setSeason} />
        <Chips options={t.occasions} value={occ} onChange={setOcc} />
        <Chips options={Object.values(t.statuses)} value={status} onChange={setStatus} />
        <div className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4">
          <button className="chip" aria-pressed={stale} onClick={() => setStale(!stale)}>Seit 90 Tagen ungetragen</button>
          {colors.map((c) => <button key={c} aria-label={`Farbe ${colorName(c)}`} aria-pressed={color === c} onClick={() => setColor(color === c ? undefined : c)} className={`rounded-full p-1 border-2 ${color === c ? 'border-fg' : 'border-transparent'}`}><Swatch hex={c} /></button>)}
        </div>
        <Chips options={SORTS} value={sort} onChange={setSort} />
        </div>}
      </div>
      <p className="text-xs text-muted mb-3">{list.length} von {items?.length ?? 0} Teilen</p>
      {items && !items.length && <p className="text-muted py-16 text-center">Noch leer. Tippe auf „+ Teil“ oder lade den Demo-Schrank im Profil.</p>}
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {list.map((i) => (
          <li key={i.id} style={{ contentVisibility: 'auto', containIntrinsicSize: '200px' }}>
            <Link to={`/item/${i.id}`} className="block rounded-2xl bg-card border border-line overflow-hidden relative active:scale-[.98] transition">
              <Thumb blob={i.thumb} alt={`${i.name}, ${colorName(i.color)}`} className="w-full aspect-square p-3 checker" />
              {i.fav && <span className="absolute top-2 right-2 text-accent" aria-label="Favorit">★</span>}
              {i.status !== 'clean' && <span className="absolute top-2 left-2 rounded-full bg-fg text-bg text-[10px] px-2 py-0.5">{t.statuses[i.status]}</span>}
              <div className="px-3 py-2"><p className="text-sm font-medium truncate">{i.name}</p><p className="text-xs text-muted truncate">{colorName(i.color)}{i.brand ? ` · ${i.brand}` : ''}</p></div>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  )
}
