import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { EVENTS, t } from '../i18n/de'
import { db, type Layer } from '../lib/db'
import { useAiReady, useItems, useSetting } from '../lib/hooks'
import { ask, parseOutfitIds, toJpegBase64 } from '../lib/ai'
import { toast } from '../lib/toast'
import { findPlace, forecast, myPosition, type Day, type Place } from '../lib/weather'
import { capsule, wxFilter, wxTip } from '../lib/plan'
import { outfitScore, randomOutfit } from '../lib/outfit'
import OutfitView from '../components/OutfitView'
import { Chips, Page, Section, Thumb } from '../components/ui'

const wd = (s: string) => new Date(s).toLocaleDateString('de', { weekday: 'short', day: 'numeric' })

function usePlace() {
  const [place, setPlace] = useSetting<Place | null>('place', null)
  const [days, setDays] = useState<Day[]>()
  const [err, setErr] = useState<string>()
  useEffect(() => { if (place) forecast(place).then(setDays).catch(() => setErr('Wetter ist offline nicht verfügbar.')) }, [place])
  const search = async (q: string) => { setErr(undefined); try { const p = await findPlace(q); p ? setPlace(p) : setErr('Ort nicht gefunden.') } catch { setErr('Keine Verbindung.') } }
  const locate = async () => { setErr(undefined); try { const g = await myPosition(); setPlace({ name: 'Mein Standort', lat: g.coords.latitude, lon: g.coords.longitude }) } catch { setErr('Standort nicht erlaubt. Gib einen Ort ein.') } }
  return { place, days, err, search, locate }
}
const PlaceBox = ({ w }: { w: ReturnType<typeof usePlace> }) => {
  const [q, setQ] = useState('')
  return (<>
    <form className="flex gap-2 mb-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void w.search(q.trim()) }}>
      <input className="field flex-1" aria-label="Ort" placeholder="Ort eingeben" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn">Suchen</button></form>
    <button className="chip mb-2" onClick={() => void w.locate()}>Meinen Standort verwenden</button>
    {w.err && <p role="alert" className="text-sm rounded-xl bg-accent/15 p-3 mb-2">{w.err}</p>}
  </>)
}

function Weather() {
  const w = usePlace(); const items = useItems(); const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const [sel, setSel] = useState(0); const [layers, setLayers] = useState<Layer[]>([]); const nav = useNavigate()
  const d = w.days?.[sel]
  useEffect(() => { if (d && items) setLayers(randomOutfit(items, wxFilter(d))) }, [d, items?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  async function open() { const id = await db.outfits.add({ name: `Outfit ${wd(d!.date)}`, tags: ['Wetter'], fav: false, layers, createdAt: Date.now() }); nav(`/outfit/${id}`) }
  return (<>
    <PlaceBox w={w} />
    {w.place && <p className="text-sm text-muted mb-3">{w.place.name}</p>}
    {w.days && <ul className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4 mb-4">{w.days.slice(0, 7).map((x, i) => (
      <li key={x.date}><button aria-pressed={sel === i} onClick={() => setSel(i)} className="chip flex-col py-2 h-auto"><span className="text-xs">{wd(x.date)}</span><span className="display text-lg">{Math.round(x.tmax)}°</span><span className="text-[10px] opacity-70">{x.rain} %</span></button></li>))}</ul>}
    {d && <><p className="text-sm mb-3">{wxTip(d)}</p><OutfitView layers={layers} items={map} />
      <p className="text-xs text-muted mt-2">{layers.length ? `Farbscore ${outfitScore(layers, map).score}` : 'Kein passendes Outfit im Schrank gefunden.'}</p>
      <div className="grid grid-cols-2 gap-2 mt-3"><button className="btn" onClick={() => setLayers(randomOutfit(items ?? [], wxFilter(d)))}>Anderer Vorschlag</button><button className="btn btn-primary" disabled={!layers.length} onClick={() => void open()}>Im Builder öffnen</button></div></>}
    {!w.place && <p className="text-sm text-muted">Wetter und Standort werden nur abgefragt, wenn du hier einen Ort wählst. Die Morgen-Benachrichtigung ist als Web-App nicht zuverlässig machbar und fehlt deshalb.</p>}
  </>)
}

function Pack() {
  const w = usePlace(); const items = useItems(); const ai = useAiReady()
  const [days, setDays] = useSetting('packDays', 5); const [temp, setTemp] = useState<string[]>(['mild']); const [occ, setOcc] = useState<string[]>(['Alltag'])
  const [checked, setChecked] = useSetting<number[]>('packChecked', [])
  const avg = w.days ? w.days.slice(0, days).reduce((s, x) => s + x.tmax, 0) / Math.min(days, w.days.length) : undefined
  useEffect(() => { if (avg !== undefined) setTemp([avg < 12 ? 'kalt' : avg > 22 ? 'warm' : 'mild']) }, [avg])
  const pack = useMemo(() => capsule(items ?? [], { days, temp: (temp[0] ?? 'mild') as 'mild', occasions: occ }), [items, days, temp, occ])
  async function scanCase(f?: File) { // Koffer-Scan: Foto vom gepackten Koffer, die KI hakt erkannte Teile ab
    if (!f) return
    try {
      const r = await ask('Du siehst ein Foto eines gepackten Koffers oder einer Auslage. Prüfe, welche Teile aus der Liste (id|Name|Farbe) sichtbar sind. Antworte mit genau einer Zeile: OUTFIT: id,id,id (nur sichere Treffer).', [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toJpegBase64(f, 1024) } }, { type: 'text', text: pack.items.map((i) => `${i.id}|${i.name}|${i.color}`).join('\n') }] }], 200)
      const ids = parseOutfitIds(r.text, new Set(pack.items.map((i) => i.id!))); setChecked([...new Set([...checked, ...ids])])
      toast(`${ids.length} erkannt, ${pack.items.length - new Set([...checked, ...ids]).size} fehlen noch`)
    } catch (e) { toast((e as Error).message) }
  }
  return (<>
    <p className="label">Reiseziel (optional, für das Wetter)</p><PlaceBox w={w} />
    <label className="flex items-center gap-3 text-sm my-3">Tage: <b>{days}</b><input type="range" min={1} max={14} value={days} onChange={(e) => setDays(+e.target.value)} className="flex-1" /></label>
    <Chips options={['kalt', 'mild', 'warm']} value={temp} onChange={(v) => v[0] && setTemp(v)} /><div className="h-2" />
    <Chips multi options={t.occasions} value={occ} onChange={setOcc} />
    {avg !== undefined && <p className="text-xs text-muted mt-2">⌀ {Math.round(avg)} °C am Ziel in den nächsten {Math.min(days, 14)} Tagen.</p>}
    <Section title={`Packliste (${pack.items.length} Teile)`}>
      {!pack.items.length && <p className="text-sm text-muted">Nichts Passendes im Schrank gefunden.</p>}
      <ul>{pack.items.map((i) => { const on = checked.includes(i.id!); return (
        <li key={i.id}><label className="flex items-center gap-3 min-h-12"><input type="checkbox" className="size-5" checked={on} onChange={() => setChecked(on ? checked.filter((x) => x !== i.id) : [...checked, i.id!])} /><Thumb blob={i.thumb} alt="" className="size-10" /><span className={`text-sm ${on ? 'line-through text-muted' : ''}`}>{i.name}</span></label></li>) })}</ul>
      {!!pack.items.length && <div className="flex items-center gap-3"><button className="text-xs underline min-h-11" onClick={() => setChecked([])}>Haken zurücksetzen</button>
        {ai && <label className="chip cursor-pointer">✦ Koffer-Scan<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => void scanCase(e.target.files?.[0])} /></label>}</div>}
      <p className="text-xs text-muted mt-1">{checked.filter((id) => pack.items.some((i) => i.id === id)).length} von {pack.items.length} eingepackt.</p>
    </Section>
    <Section title="Outfit pro Tag">
      {pack.plan.map((d, k) => <div key={k} className="flex items-center gap-2 mb-1.5"><span className="w-12 text-xs text-muted">Tag {k + 1}</span>{d.map((i) => <Thumb key={i.id} blob={i.thumb} alt={i.name} className="size-12 rounded-lg bg-card border border-line p-0.5" />)}</div>)}
    </Section>
  </>)
}

function Event() {
  const items = useItems(); const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const [ev, setEv] = useState<string[]>([]); const [layers, setLayers] = useState<Layer[]>([]); const nav = useNavigate()
  const e = EVENTS.find((x) => x.name === ev[0])
  const gen = () => e && setLayers(randomOutfit(items ?? [], { occasion: e.occasion, cold: false }))
  useEffect(() => { setLayers([]); gen() }, [ev[0], items?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  async function save() { const id = await db.outfits.add({ name: e!.name, occasion: e!.occasion, tags: [e!.name], fav: false, layers, createdAt: Date.now() }); nav(`/outfit/${id}`) }
  return (<>
    <Chips options={EVENTS.map((x) => x.name)} value={ev} onChange={setEv} />
    {e && <div className="mt-4 pop">
      <p className="display text-xl">{e.code}</p>
      <p className="text-sm mt-2"><b>Gut:</b> {e.dos}</p><p className="text-sm mb-4"><b>Besser nicht:</b> {e.donts}</p>
      <OutfitView layers={layers} items={map} />
      {!layers.length && <p className="text-xs text-muted mt-2">Im Schrank ist nichts für „{e.occasion}“ markiert. Ergänze Anlässe an deinen Teilen.</p>}
      <div className="grid grid-cols-2 gap-2 mt-3"><button className="btn" onClick={gen}>Anderer Vorschlag</button><button className="btn btn-primary" disabled={!layers.length} onClick={() => void save()}>Im Builder öffnen</button></div>
    </div>}
  </>)
}

export default function Planer() {
  const [tab, setTab] = useState(['Wetter']); const nav = useNavigate()
  return (
    <Page title="Planer" eyebrow="Wetter · Reise · Anlass" action={<button className="btn" onClick={() => nav('/outfits')}>Zurück</button>}>
      <Chips options={['Wetter', 'Packliste', 'Anlass']} value={tab} onChange={(v) => v[0] && setTab(v)} /><div className="h-4" />
      {tab[0] === 'Wetter' ? <Weather /> : tab[0] === 'Packliste' ? <Pack /> : <Event />}
    </Page>
  )
}
