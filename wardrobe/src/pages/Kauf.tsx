import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Item, type Wish } from '../lib/db'
import { useAiReady, useCategories, useItems, useSetting } from '../lib/hooks'
import { ask, wardrobeText } from '../lib/ai'
import { capsulePick, comboCount, gaps, resalePrice, sellText, sustainability, wishMatch, buyAdvice } from '../lib/shop'
import { resize } from '../lib/image'
import { toast } from '../lib/toast'
import { Chips, Empty, Page, Section, Stat, Swatch, Thumb } from '../components/ui'

const TABS = ['Lücken', 'Wunschliste', 'Kapsel', 'Nachhaltig', 'Verkaufen']

function Gaps({ items }: { items: Item[] }) {
  const base = useMemo(() => comboCount(items), [items]); const g = useMemo(() => gaps(items), [items])
  const ai = useAiReady(); const [txt, setTxt] = useState<string>(); const [busy, setBusy] = useState(false)
  async function advise() {
    setBusy(true)
    try {
      const r = await ask('Du bist ein ehrlicher Kaufberater für Mode. Antworte auf Deutsch in höchstens 6 Sätzen: Was sind die 3 sinnvollsten Anschaffungen für diesen Schrank, und warum? Keine Markenwerbung, auf Wiederverwendbarkeit achten.', [{ role: 'user', content: `Schrank (id|Name|Kategorie|Hex|Jahreszeiten|Anlässe):\n${wardrobeText(items)}\n\nBekannte Lücken: ${g.slice(0, 5).map((x) => x.name).join(', ') || 'keine'}` }], 500)
      setTxt(r.text)
    } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (<>
    <div className="grid grid-cols-2 gap-3 mb-6"><Stat v={base} l="Kombinationen heute" /><Stat v={g.length ? `+${g[0].gain}` : '–'} l="durch das beste neue Teil" /></div>
    <Section title="Dir fehlt (nach Wirkung sortiert)">
      {!g.length && <p className="text-sm text-muted">Alle Basics sind vorhanden. Beeindruckend.</p>}
      <ul className="space-y-2">{g.map((x) => (
        <li key={x.name} className="card p-4 flex items-center gap-3"><Swatch hex={x.color} size={34} />
          <div className="flex-1 min-w-0"><p className="font-medium text-sm">{x.name}</p><p className="text-xs text-muted">{x.why}</p></div>
          <div className="text-right shrink-0"><p className="display text-xl text-accent">{x.gain ? `+${x.gain}` : '·'}</p><p className="text-[10px] uppercase tracking-widest text-muted">Looks</p></div>
          <button className="btn !px-3" aria-label={`${x.name} zur Wunschliste`} onClick={() => { void db.wishlist.add({ name: x.name, priority: 2, color: x.color }); toast(`„${x.name}“ auf der Wunschliste`) }}>＋</button>
        </li>))}</ul>
    </Section>
    {ai && <><button className="btn btn-primary w-full" disabled={busy} onClick={() => void advise()}>{busy ? 'KI denkt nach …' : '✦ KI-Kaufberatung'}</button>{txt && <p className="card p-4 mt-3 text-sm whitespace-pre-wrap pop">{txt}</p>}</>}
  </>)
}

export function Verdict({ w, items, budget }: { w: Wish; items: Item[]; budget?: number }) {
  const a = buyAdvice({ color: w.color, price: w.price, category: w.category }, items, budget)
  return <div className="mt-2 text-sm"><span className={`chip ${a.verdict === 'yes' ? '!bg-accent !text-white' : ''}`}>{a.verdict === 'yes' ? 'Lohnt sich' : a.verdict === 'maybe' ? 'Überlegen' : 'Eher nicht'}</span> <span className="text-muted">{a.lines.join(' ')}</span></div>
}

function Wishes({ items }: { items: Item[] }) {
  const wishes = useLiveQuery(() => db.wishlist.orderBy('priority').toArray(), []); const cats = useCategories(); const ai = useAiReady()
  const [f, setF] = useState<{ name: string; price: string; link: string; priority: string[]; category: string[]; color: string; img?: Blob }>({ name: '', price: '', link: '', priority: ['2'], category: ['Oberteil'], color: '#4a6a94' })
  const [adv, setAdv] = useState<Record<number, string>>({}); const [budget, setBudget] = useSetting('budget', ''); const [brand, setBrand] = useState('')
  async function add() {
    if (!f.name.trim()) return
    await db.wishlist.add({ name: f.name.trim(), price: f.price ? Number(f.price.replace(',', '.')) : undefined, link: f.link || undefined, priority: Number(f.priority[0] ?? 2), color: f.color, img: f.img, brand: brand.trim() || undefined, ...{ category: f.category[0] } } as Wish)
    setF({ ...f, name: '', price: '', link: '', img: undefined }); setBrand(''); toast('Zur Wunschliste hinzugefügt')
  }
  async function advise(w: Wish & { category?: string }) {
    try {
      const r = await ask('Du bist ein ehrlicher Kaufberater. Antworte auf Deutsch in max. 6 kurzen Sätzen und ende mit „Urteil: kaufen / warten / lassen“. Beurteile: 1) passt es zum Stil, der sich aus dem Schrank ergibt, und wirkt es frisch, 2) welche vorhandenen Teile passen dazu oder ist etwas Ähnliches schon da, 3) ob die Marke für diesen Preis ein faires Preis-Leistungs-Verhältnis hat (sage ehrlich, wenn du die Marke nicht kennst), 4) ob es zum Budget passt.', [{ role: 'user', content: `Schrank:\n${wardrobeText(items)}\n\nWunsch: ${w.name}, Marke ${w.brand ?? '?'}, Kategorie ${w.category ?? '?'}, Farbe ${w.color ?? '?'}, Preis ${w.price ?? '?'} €, Budget ${budget || '?'} €` }], 350)
      setAdv((a) => ({ ...a, [w.id!]: r.text }))
    } catch (e) { toast((e as Error).message) }
  }
  return (<>
    <div className="card p-4 mb-6 space-y-3">
      <input className="field" aria-label="Name des Wunschteils" placeholder="Was wünschst du dir?" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Chips options={cats} value={f.category} onChange={(v) => v[0] && setF({ ...f, category: v })} />
      <div className="grid grid-cols-2 gap-2"><input className="field" placeholder="Marke" aria-label="Marke" value={brand} onChange={(e) => setBrand(e.target.value)} /><input className="field" inputMode="decimal" placeholder="Preis €" aria-label="Preis" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /><input className="field col-span-2" placeholder="Link" aria-label="Link" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} /></div>
      <div className="flex items-center gap-3"><label className="text-xs">Farbe<input type="color" aria-label="Farbe wählen" className="block size-11" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
        <label className="btn flex-1 cursor-pointer">{f.img ? '✓ Foto' : 'Foto wählen'}<input type="file" accept="image/*" hidden onChange={async (e) => { const x = e.target.files?.[0]; if (x) setF({ ...f, img: await resize(x, 400) }) }} /></label></div>
      <div><span className="label">Priorität</span><Chips options={['1', '2', '3']} value={f.priority} onChange={(v) => v[0] && setF({ ...f, priority: v })} /></div>
      <button className="btn btn-primary w-full" disabled={!f.name.trim()} onClick={() => void add()}>Hinzufügen</button>
    </div>
    <div className="flex items-center gap-3 mb-4"><label className="text-sm flex-1">Budget pro Teil (€)<input className="field mt-1" inputMode="decimal" aria-label="Budget pro Teil" placeholder="z. B. 80" value={budget} onChange={(e) => void setBudget(e.target.value)} /></label>
      <Link to="/paket" className="btn">Paket planen</Link></div>
    {wishes && !wishes.length && <Empty cat="Tasche" text="Noch keine Wünsche. Fehlende Teile aus „Lücken“ oder „Inspiration“ landen hier." />}
    <ul className="space-y-3">{(wishes ?? []).map((w) => { const m = wishMatch({ color: w.color, category: (w as Wish & { category?: string }).category }, items); return (
      <li key={w.id} className="card p-4">
        <div className="flex items-center gap-3">{w.img ? <Thumb blob={w.img} alt="" className="size-14 rounded-xl" /> : w.color && <Swatch hex={w.color} size={40} />}
          <div className="flex-1 min-w-0"><p className="font-medium truncate">{w.name}</p><p className="text-xs text-muted">Priorität {w.priority}{w.price ? ` · ${w.price} €` : ''}{w.link && <> · <a className="underline" href={w.link} target="_blank" rel="noreferrer noopener">Link</a></>}</p></div>
          <button className="text-xs underline min-h-11 px-2" onClick={() => { const copy = { ...w }; void db.wishlist.delete(w.id!); toast('Gekauft oder entfernt', () => void db.wishlist.add(copy)) }}>Erledigt</button></div>
        <Verdict w={w} items={items} budget={Number(String(budget).replace(',', '.')) || undefined} />
        <p className="text-sm mt-2">{m.similar ? <>Du hast schon etwas Ähnliches: <Link className="underline" to={`/item/${m.similar.id}`}>{m.similar.name}</Link>.</> : <>Passt zu <b>{m.fits}</b> deiner Teile.</>}</p>
        {ai && <button className="chip mt-2" onClick={() => void advise(w as Wish & { category?: string })}>✦ KI fragen</button>}
        {adv[w.id!] && <p className="text-sm mt-2 rounded-2xl bg-bg p-3 whitespace-pre-wrap">{adv[w.id!]}</p>}
      </li>) })}</ul>
  </>)
}

function Capsule({ items }: { items: Item[] }) {
  const [n, setN] = useState(33); const pick = useMemo(() => capsulePick(items, n), [items, n])
  const combos = useMemo(() => comboCount(pick), [pick]); const all = useMemo(() => comboCount(items), [items])
  return (<>
    <p className="text-sm text-muted mb-4">Challenge: Mit wenigen Teilen auskommen, z. B. 33 Teile für 3 Monate. Die App wählt neutrale, vielgetragene Teile in ausgewogenen Anteilen.</p>
    <label className="flex items-center gap-3 text-sm mb-4">Teile: <b className="w-8">{n}</b><input type="range" min={10} max={60} value={n} onChange={(e) => setN(+e.target.value)} className="flex-1 accent-[var(--accent)]" /></label>
    <div className="grid grid-cols-2 gap-3 mb-5"><Stat v={pick.length} l="ausgewählt" /><Stat v={`${combos}`} l={`Kombis (von ${all})`} /></div>
    <ul className="grid grid-cols-4 gap-2 mb-5">{pick.map((i) => <li key={i.id}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square card p-1" /></li>)}</ul>
    <button className="btn btn-primary w-full" disabled={!pick.length} onClick={async () => {
      await db.transaction('rw', db.items, async () => { for (const i of items) { const t = i.tags.filter((x) => x !== 'Kapsel'); await db.items.update(i.id!, { tags: pick.some((p) => p.id === i.id) ? [...t, 'Kapsel'] : t }) } })
      toast(`Sammlung „Kapsel“ mit ${pick.length} Teilen gespeichert`) }}>Als Sammlung „Kapsel“ speichern</button>
  </>)
}

function Sustain({ items }: { items: Item[] }) {
  const s = useMemo(() => sustainability(items), [items])
  return (<>
    <div className="card p-6 text-center mb-5"><p className="display text-6xl text-sage">{s.score}</p><p className="label mt-2">von 100</p></div>
    <div className="grid grid-cols-3 gap-2 mb-5"><Stat v={s.avgWorn.toFixed(1)} l="⌀ getragen" /><Stat v={`${Math.round(s.share5 * 100)}%`} l="≥ 5× getragen" /><Stat v={`${Math.round(s.secondhand * 100)}%`} l="Secondhand" /></div>
    <p className="text-sm text-muted">Der Wert zeigt nur, wie intensiv du deine Sachen nutzt (50 %), wie viele Teile du regelmäßig trägst (30 %) und wie viel Secondhand im Schrank hängt (20 %). Er ist keine Wertung. Tipp: Tag „Secondhand“ vergeben oder als Kaufort „Vinted“ eintragen.</p>
  </>)
}

function Sell({ items, initial }: { items: Item[]; initial?: number }) {
  const [id, setId] = useState<number | undefined>(initial); const ai = useAiReady()
  const it = items.find((x) => x.id === id); const sug = it && resalePrice(it.price, it.condition)
  const [override, setOverride] = useState<string>(''); const [text, setText] = useState<string>(); const [busy, setBusy] = useState(false)
  const price = override ? Number(override) : sug
  const base = it ? sellText(it, price) : ''
  async function improve() {
    setBusy(true)
    try { const r = await ask('Du schreibst Kleinanzeigen-Texte für Vinted/Kleinanzeigen auf Deutsch: freundlich, ehrlich, mit Stichpunkten, max. 120 Wörter, keine erfundenen Fakten.', [{ role: 'user', content: `Verbessere diesen Entwurf, erfinde nichts dazu:\n\n${base}` }], 400); setText(r.text) }
    catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  async function image() {
    if (!it) return
    const bmp = await createImageBitmap(it.img); const c = document.createElement('canvas'); c.width = c.height = 1000
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, 1000, 1000); x.drawImage(bmp, 50, 50, 900, 900)
    const a = document.createElement('a'); a.href = c.toDataURL('image/jpeg', 0.92); a.download = `${it.name}.jpg`; a.click()
  }
  return (<>
    <p className="text-sm text-muted mb-3">Wähle ein Teil, das du verkaufen möchtest.</p>
    <div className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4 mb-5">{items.map((i) => <button key={i.id} aria-pressed={i.id === id} aria-label={i.name} onClick={() => { setId(i.id); setText(undefined); setOverride('') }} className={`shrink-0 w-20 card p-1 ${i.id === id ? 'ring-2 ring-accent' : ''}`}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square" /></button>)}</div>
    {it && <div className="pop space-y-3">
      <label><span className="label">Preis € {sug ? `(Vorschlag ${sug} €)` : '(kein Neupreis hinterlegt)'}</span><input className="field" inputMode="numeric" value={override} placeholder={String(sug ?? '')} onChange={(e) => setOverride(e.target.value.replace(/\D/g, ''))} /></label>
      <textarea className="field py-3 min-h-48" aria-label="Verkaufstext" value={text ?? base} onChange={(e) => setText(e.target.value)} />
      <div className="grid grid-cols-2 gap-2"><button className="btn btn-primary" onClick={() => { void navigator.clipboard?.writeText(text ?? base); toast('Text kopiert') }}>Text kopieren</button><button className="btn" onClick={() => void image()}>Bild speichern</button></div>
      {ai && <button className="btn w-full" disabled={busy} onClick={() => void improve()}>{busy ? 'Schreibe …' : '✦ Mit KI verbessern'}</button>}
      <div className="flex gap-2"><button className="btn flex-1" onClick={async () => { await db.items.update(it.id!, { status: 'sold' }); toast('Als aussortiert markiert', () => void db.items.update(it.id!, { status: 'clean' })) }}>Als verkauft markieren</button></div>
    </div>}
  </>)
}

export default function Kauf() {
  const items = useItems(); const [sp] = useSearchParams(); const nav = useNavigate()
  const [tab, setTab] = useState([sp.get('item') ? 'Verkaufen' : 'Lücken'])
  const act = (items ?? []).filter((i) => i.status !== 'sold')
  return (
    <Page title="Einkauf" eyebrow="Klüger shoppen" action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <Chips options={TABS} value={tab} onChange={(v) => v[0] && setTab(v)} /><div className="h-5" />
      {!items ? <div className="skeleton rounded-3xl h-40" /> : tab[0] === 'Lücken' ? <Gaps items={items} /> : tab[0] === 'Wunschliste' ? <Wishes items={items} /> : tab[0] === 'Kapsel' ? <Capsule items={items} /> : tab[0] === 'Nachhaltig' ? <Sustain items={items} /> : <Sell items={act} initial={sp.get('item') ? Number(sp.get('item')) : undefined} />}
    </Page>
  )
}
