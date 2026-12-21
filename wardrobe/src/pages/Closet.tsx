import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AREAS, areaOf, JEWEL_TYPES, t } from '../i18n/de'
import { db, type Item } from '../lib/db'
import { useAiReady, useCalendar, useCategories, useItems, useSetting } from '../lib/hooks'
import { addPhotoItem } from '../lib/addItem'
import { colorName } from '../lib/color'
import { dayKey, streak } from '../lib/streak'
import { rotation, seasonKey, seasonOf } from '../lib/season'
import { haptic, toast } from '../lib/toast'
import OutfitView from '../components/OutfitView'
import { Chips, Empty, Page, Swatch, Thumb } from '../components/ui'

const SORTS = ['Neueste', 'Meistgetragen', 'Seltenst getragen', 'Name']
const DAY = 864e5
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht' }

function Hero({ items }: { items: Item[] }) {
  const [name] = useSetting('name', '')
  const cal = useCalendar(); const outfits = useLiveQuery(() => db.outfits.toArray(), [])
  const map = useMemo(() => new Map(items.map((i) => [i.id!, i])), [items])
  const today = dayKey(new Date()); const o = outfits?.find((x) => x.id === cal?.find((c) => c.date === today)?.outfitId)
  const st = streak((cal ?? []).map((c) => c.date)); const [seen] = useSetting('seasonSeen', '')
  const rot = rotation(items, seasonOf()); const lateLent = items.filter((i) => i.status === 'lent' && i.lentAt && Date.now() - i.lentAt > 30 * DAY)
  const note = (to: string, text: string) => <Link key={to} to={to} className="block rounded-2xl bg-accent/15 px-4 py-3 text-sm mb-3 pop">{text} <span className="underline">Ansehen</span></Link>
  return (<>
    {seen !== seasonKey() && (rot.pack.length > 0 || rot.unpack.length > 0) && note('/saison', `Neue Saison: ${seasonOf()}. ${rot.pack.length} Teile einlagern, ${rot.unpack.length} rausholen?`)}
    {lateLent.length > 0 && note('/waesche', `${lateLent.length} ${lateLent.length === 1 ? 'Teil ist' : 'Teile sind'} seit über 30 Tagen verliehen.`)}
    <section className="card p-5 mb-6 relative overflow-hidden">
      <div aria-hidden className="absolute -right-10 -top-10 size-40 rounded-full blur-3xl" style={{ background: 'var(--glow)' }} />
      <p className="label !mb-1">{new Date().toLocaleDateString('de', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <p className="display text-3xl leading-tight">{greet()}{name ? `, ${name}` : ''}.</p>
      <div className="flex items-center gap-4 mt-4">
        {o ? <>
          <Link to={`/outfit/${o.id}`} className="w-24 shrink-0"><OutfitView layers={o.layers} items={map} className="!rounded-2xl" /></Link>
          <div className="min-w-0"><p className="label !mb-0.5">Heute</p><p className="display text-xl truncate">{o.name}</p><p className="text-xs text-muted">{o.layers.length} Teile</p></div>
        </> : <div className="flex-1"><p className="text-sm text-muted mb-3">Für heute ist noch kein Outfit eingetragen.</p>
          <div className="flex gap-2 flex-wrap"><Link to="/planer" className="btn btn-primary">Vorschlag nach Wetter</Link><Link to="/outfit/neu" className="btn">Selbst bauen</Link></div></div>}
        {st > 0 && <div className="ml-auto text-center shrink-0" title="Tage in Folge mit eingetragenem Outfit"><p className="display text-3xl leading-none text-accent">{st}</p><p className="text-[10px] uppercase tracking-widest text-muted mt-1">Streak</p></div>}
      </div>
    </section></>
  )
}

export default function Closet() {
  const items = useItems(); const nav = useNavigate(); const categories = useCategories(); const aiReady = useAiReady()
  const [aiImport, setAiImport] = useSetting('aiImport', false)
  const [q, setQ] = useState(''); const [cat, setCat] = useState<string[]>([]); const [season, setSeason] = useState<string[]>([])
  const [occ, setOcc] = useState<string[]>([]); const [status, setStatus] = useState<string[]>([]); const [fav, setFav] = useState(false)
  const [stale, setStale] = useState(false); const [color, setColor] = useState<string>(); const [sort, setSort] = useState<string[]>(['Neueste'])
  const [tag, setTag] = useState<string[]>([])
  const [area, setArea] = useState<string[]>([]); const [jt, setJt] = useState<string[]>([])
  const [open, setOpen] = useState(false); const [more, setMore] = useState(false)
  const [busy, setBusy] = useState<string>(); const [rmBg, setRmBg] = useState(true); const [msg, setMsg] = useState<string>()
  const [sel, setSel] = useState<number[] | null>(null)
  const camRef = useRef<HTMLInputElement>(null); const galRef = useRef<HTMLInputElement>(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const stKey = Object.keys(t.statuses).find((k) => t.statuses[k] === status[0])
    const r = (items ?? []).filter((i) =>
      (!area[0] || areaOf(i.category) === area[0]) && (!jt[0] || i.sub === jt[0]) && (!cat[0] || i.category === cat[0]) && (!season[0] || i.seasons.includes(season[0])) && (!occ[0] || i.occasions.includes(occ[0])) &&
      (!stKey || i.status === stKey) && (!fav || i.fav) && (!tag[0] || i.tags.includes(tag[0])) &&
      (!stale || !i.lastWorn || Date.now() - i.lastWorn > 90 * DAY) && (!color || i.colors.includes(color)) &&
      (!s || [i.name, i.brand, ...i.tags, colorName(i.color)].join(' ').toLowerCase().includes(s)))
    const by: Record<string, (a: Item, b: Item) => number> = {
      Neueste: (a, b) => b.createdAt - a.createdAt, Meistgetragen: (a, b) => b.wornCount - a.wornCount,
      'Seltenst getragen': (a, b) => a.wornCount - b.wornCount, Name: (a, b) => a.name.localeCompare(b.name, 'de'),
    }
    return r.sort(by[sort[0] ?? 'Neueste'])
  }, [items, q, cat, season, occ, status, fav, stale, color, sort, tag, area, jt])
  const colors = useMemo(() => [...new Set((items ?? []).map((i) => i.color))], [items])
  const tags = useMemo(() => [...new Set((items ?? []).flatMap((i) => i.tags))].filter((x) => x !== 'demo').sort(), [items])
  const filtered = !!(q || area[0] || jt[0] || cat[0] || season[0] || occ[0] || status[0] || fav || stale || color || tag[0])

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    const ids: number[] = []; let failed = 0, aiFailed = 0
    for (const [n, f] of [...files].entries()) {
      setBusy(`Foto ${n + 1} von ${files.length} wird verarbeitet …`)
      try {
        const r = await addPhotoItem(f, { rmBg, ai: aiImport && aiReady, category: area[0] === 'Schuhe' ? 'Schuhe' : area[0] === 'Schmuck' ? 'Schmuck' : cat[0] })
        ids.push(r.id); if (r.bgFailed) failed++; if (r.aiFailed) aiFailed++
      } catch (e) { setMsg('Ein Foto konnte nicht gespeichert werden (Speicher voll oder Bild defekt).'); console.error(e) }
    }
    setBusy(undefined); haptic(15)
    const notes = [failed && `Hintergrund bei ${failed} Foto(s) nicht entfernt (Modell lädt beim ersten Mal aus dem Netz), Original behalten.`, aiFailed && `KI-Analyse bei ${aiFailed} Foto(s) fehlgeschlagen.`].filter(Boolean)
    if (notes.length) setMsg(notes.join(' '))
    if (ids.length === 1) nav(`/item/${ids[0]}`); else if (ids.length) toast(`${ids.length} Teile hinzugefügt`)
  }

  const toggle = (id: number) => setSel((s) => (s ?? []).includes(id) ? (s ?? []).filter((x) => x !== id) : [...(s ?? []), id])
  const bulk = async (fn: (i: Item) => Partial<Item>, text: string) => {
    const chosen = (items ?? []).filter((i) => sel?.includes(i.id!)); const before = chosen.map((i) => ({ id: i.id!, ...Object.fromEntries(Object.keys(fn(i)).map((k) => [k, i[k as keyof Item]])) }))
    await Promise.all(chosen.map((i) => db.items.update(i.id!, fn(i)))); setSel(null)
    toast(text, () => void Promise.all(before.map(({ id, ...rest }) => db.items.update(id, rest as Partial<Item>))))
  }

  return (
    <Page title="Schrank" eyebrow={`${items?.length ?? 0} Teile`} action={
      <div className="flex gap-2">
        <button className="btn" onClick={() => setSel(sel ? null : [])} aria-pressed={!!sel}>{sel ? 'Fertig' : 'Wählen'}</button>
        <button className="btn btn-primary" onClick={() => setOpen(!open)} aria-expanded={open}>+ Teil</button>
      </div>}>
      {items && !!items.length && !filtered && !sel && <Hero items={items} />}
      {open && (
        <div className="card p-4 mb-5 space-y-3 pop">
          <Link to="/scan" className="btn btn-accent w-full">◉ Auto-Scan (freihändig, mehrere Teile)</Link>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn" onClick={() => camRef.current?.click()}>Kamera</button>
            <button className="btn" onClick={() => galRef.current?.click()}>Galerie (mehrere)</button>
          </div>
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={rmBg} onChange={(e) => setRmBg(e.target.checked)} />Hintergrund automatisch entfernen</label>
          {aiReady && <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={aiImport} onChange={(e) => setAiImport(e.target.checked)} />✦ KI füllt Kategorie, Muster &amp; Co. aus (sendet Fotos verkleinert an Anthropic)</label>}
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
          <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = '' }} />
        </div>
      )}
      {busy && <p role="status" className="rounded-2xl bg-accent/15 p-3 text-sm mb-4 pop">{busy}</p>}
      {msg && <p role="alert" className="rounded-2xl bg-accent/15 p-3 text-sm mb-4" onClick={() => setMsg(undefined)}>{msg}</p>}
      <input className="field mb-3" type="search" placeholder="Suchen: Name, Marke, Farbe …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Suche" />
      <div className="space-y-2 mb-4">
        <Chips options={AREAS} value={area} onChange={(v) => { setArea(v); setCat([]); setJt([]) }} />
        {area[0] === 'Schmuck' ? <Chips options={JEWEL_TYPES} value={jt} onChange={setJt} /> : area[0] !== 'Schuhe' && <Chips options={area[0] === 'Kleidung' ? categories.filter((c) => areaOf(c) === 'Kleidung') : categories} value={cat} onChange={setCat} />}
        {!!tags.length && <Chips options={tags} value={tag} onChange={setTag} />}
        <div className="flex gap-2"><button className="chip" aria-expanded={more} onClick={() => setMore(!more)}>Filter &amp; Sortierung {more ? '▴' : '▾'}</button><button className="chip" aria-pressed={fav} onClick={() => setFav(!fav)}>★ Favoriten</button></div>
        {more && <div className="space-y-2 pop">
          <Chips options={t.seasons} value={season} onChange={setSeason} />
          <Chips options={t.occasions} value={occ} onChange={setOcc} />
          <Chips options={Object.values(t.statuses)} value={status} onChange={setStatus} />
          <div className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4 items-center">
            <button className="chip" aria-pressed={stale} onClick={() => setStale(!stale)}>Seit 90 Tagen ungetragen</button>
            {colors.map((c) => <button key={c} aria-label={`Farbe ${colorName(c)}`} aria-pressed={color === c} onClick={() => setColor(color === c ? undefined : c)} className={`rounded-full p-1 border-2 ${color === c ? 'border-fg' : 'border-transparent'}`}><Swatch hex={c} /></button>)}
          </div>
          <Chips options={SORTS} value={sort} onChange={setSort} />
        </div>}
      </div>
      {!items && <ul className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((k) => <li key={k} className="skeleton rounded-3xl aspect-[4/5]" />)}</ul>}
      {items && !items.length && <Empty text="Dein Schrank ist noch leer. Fotografiere dein erstes Teil oder lade den Demo-Schrank im Profil.">
        <button className="btn btn-primary" onClick={() => setOpen(true)}>Erstes Teil hinzufügen</button></Empty>}
      {!!items?.length && <p className="text-xs text-muted mb-3">{list.length} von {items.length} Teilen</p>}
      {!!items?.length && !list.length && <Empty cat="Hose" text="Dazu passt nichts. Lockere die Filter."><button className="btn" onClick={() => { setQ(''); setArea([]); setJt([]); setCat([]); setSeason([]); setOcc([]); setStatus([]); setFav(false); setStale(false); setColor(undefined); setTag([]) }}>Filter zurücksetzen</button></Empty>}
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {list.map((i, k) => {
          const on = sel?.includes(i.id!)
          const card = (<>
            <div className="checker"><Thumb blob={i.thumb} alt={`${i.name}, ${colorName(i.color)}`} className="w-full aspect-square p-3" /></div>
            <span className="absolute top-2.5 left-2.5 flex gap-1">{i.status !== 'clean' && <span className="rounded-full bg-fg text-bg text-[10px] px-2 py-0.5">{t.statuses[i.status]}</span>}</span>
            {i.fav && <span className="absolute top-2 right-3 text-accent" aria-label="Favorit">★</span>}
            {sel && <span className={`absolute top-2 right-2 size-6 rounded-full border-2 grid place-items-center text-xs ${on ? 'bg-accent border-accent text-white' : 'bg-card/80 border-line'}`} aria-hidden>{on ? '✓' : ''}</span>}
            <div className="px-3.5 py-3 flex items-center gap-2"><Swatch hex={i.color} size={14} /><div className="min-w-0"><p className="text-sm font-medium truncate leading-tight">{i.name}</p><p className="text-[11px] text-muted truncate">{colorName(i.color)}{i.brand ? ` · ${i.brand}` : ''}{i.wornCount ? ` · ${i.wornCount}×` : ''}</p></div></div>
          </>)
          const cls = `block card overflow-hidden relative active:scale-[.97] transition duration-150 pop ${on ? 'ring-2 ring-accent' : ''}`
          return (
            <li key={i.id} style={{ contentVisibility: 'auto', containIntrinsicSize: '260px', animationDelay: `${Math.min(k, 10) * 30}ms` }}>
              {sel ? <button className={`${cls} w-full text-left`} aria-pressed={on} onClick={() => { haptic(6); toggle(i.id!) }}>{card}</button>
                : <Link to={`/item/${i.id}`} className={cls}>{card}</Link>}
            </li>)
        })}
      </ul>
      {sel && (
        <div className="fixed bottom-24 inset-x-3 z-40 max-w-md mx-auto card p-2 flex gap-2 overflow-x-auto noscroll toast">
          <span className="self-center px-3 text-sm whitespace-nowrap">{sel.length} gewählt</span>
          <button className="chip" disabled={!sel.length} onClick={() => { const n = prompt('Sammlung/Tag (z. B. Urlaub, Arbeit)?'); if (n?.trim()) void bulk((i) => ({ tags: [...new Set([...i.tags, n.trim()])] }), `Zu „${n.trim()}“ hinzugefügt`) }}>+ Sammlung</button>
          <button className="chip" disabled={!sel.length} onClick={() => void bulk(() => ({ fav: true }), 'Als Favorit markiert')}>★</button>
          <button className="chip" disabled={!sel.length} onClick={() => void bulk(() => ({ status: 'laundry' }), 'In die Wäsche gelegt')}>Wäsche</button>
          <button className="chip" disabled={!sel.length} onClick={() => void bulk(() => ({ deletedAt: Date.now() }), `${sel.length} Teile im Papierkorb`)}>Löschen</button>
        </div>
      )}
    </Page>
  )
}
