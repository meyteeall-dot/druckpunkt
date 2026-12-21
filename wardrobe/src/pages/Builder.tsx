import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { t } from '../i18n/de'
import { db, type Layer, type Outfit } from '../lib/db'
import { useAiReady, useItems, useSetting } from '../lib/hooks'
import { useLiveQuery } from 'dexie-react-hooks'
import { ask, parseOutfitIds, wardrobeText } from '../lib/ai'
import { haptic, toast } from '../lib/toast'
import { dayKey } from '../lib/streak'
import { completions, outfitScore, randomOutfit, SLOTS, slotOf, withItem } from '../lib/outfit'
import OutfitView, { renderPng } from '../components/OutfitView'
import { Chips, Page, Section, Thumb } from '../components/ui'

const emptyOutfit = (): Outfit => ({ name: 'Neues Outfit', tags: [], fav: false, layers: [], createdAt: Date.now() })

export default function Builder() {
  const { id } = useParams(); const nav = useNavigate()
  const items = useItems(); const [theme] = useSetting('theme', 'light')
  const [o, setO] = useState<Outfit>(emptyOutfit())
  const [sel, setSel] = useState<number>()
  const [mode, setMode] = useState<string[]>(['Collage'])
  const [filt, setFilt] = useState<{ season: string[]; occasion: string[] }>({ season: [], occasion: [] })
  const [msg, setMsg] = useState<string>()
  const [wm, setWm] = useState(true)
  const ai = useAiReady(); const [desc, setDesc] = useState(''); const [aiBusy, setAiBusy] = useState(false); const [review, setReview] = useState<string>()
  const doll = useLiveQuery(async () => (await db.settings.get('doll'))?.value as Blob | undefined, []); const [useDoll, setUseDoll] = useState(false)
  const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const valid = o.layers.filter((l) => map.has(l.itemId))

  useEffect(() => { if (id !== 'neu') void db.outfits.get(Number(id)).then((x) => x && setO(x)) }, [id])
  const setLayers = (layers: Layer[]) => setO((p) => ({ ...p, layers }))
  const { score, notes } = outfitScore(valid, map)
  const sug = useMemo(() => completions(items ?? [], valid), [items, o.layers]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = sel !== undefined ? o.layers[sel] : undefined
  const patch = (p: Partial<Layer>) => sel !== undefined && setLayers(o.layers.map((l, i) => (i === sel ? { ...l, ...p } : l)))

  async function save(): Promise<number> {
    const rec = { ...o, layers: valid }
    const nid = o.id ? (await db.outfits.put(rec), o.id) : await db.outfits.add(rec)
    setO({ ...rec, id: nid }); haptic(15); toast('Gespeichert'); if (id === 'neu') nav(`/outfit/${nid}`, { replace: true })
    return nid
  }
  async function share(ratio: '1:1' | '9:16') {
    try {
      const blob = await renderPng(valid, map, ratio, theme === 'dark', wm, useDoll ? doll : undefined)
      const file = new File([blob], `${o.name}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: o.name })
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click() }
    } catch (e) { if ((e as Error).name !== 'AbortError') setMsg('Export fehlgeschlagen.') }
  }
  const wearToday = async () => {
    const oid = o.id ?? (await save())
    const today = dayKey(new Date())
    for (const l of valid) { const it = map.get(l.itemId)!; await db.items.update(l.itemId, { wornCount: it.wornCount + 1, lastWorn: Date.now() }) }
    await db.calendar.put({ date: today, outfitId: oid })
    haptic(20); toast('Eingetragen: heute getragen')
  }
  const dup = async () => { const { id: _i, ...rest } = o; const nid = await db.outfits.add({ ...rest, name: o.name + ' (Kopie)', createdAt: Date.now() }); nav(`/outfit/${nid}`) }
  const del = async () => { if (!o.id) return; const copy = o; await db.outfits.delete(o.id); nav('/outfits'); toast(`„${copy.name}“ gelöscht`, () => void db.outfits.put(copy)) }

  async function fromText() {
    setAiBusy(true)
    try {
      const r = await ask(`Du stellst Outfits aus einem Schrank zusammen. Schrank (id|Name|Kategorie|Hex|Jahreszeiten|Anlässe):\n${wardrobeText(items ?? [])}\n\nWähle 3 bis 6 passende Teile. Erkläre in 2 Sätzen auf Deutsch, warum. Schließe mit einer eigenen Zeile "OUTFIT: id,id,id" (nur Ids aus der Liste, höchstens ein Teil je Kategorie, Kleid ersetzt Oberteil und Hose).`, [{ role: 'user', content: desc }], 500)
      const ids = parseOutfitIds(r.text, new Set(map.keys())); let L: Layer[] = []
      for (const id of ids) L = withItem(L, map.get(id)!, map)
      if (!L.length) toast('Dazu fand die KI nichts Passendes im Schrank.'); else { setLayers(L); setSel(undefined); setReview(r.text.replace(/^\s*OUTFIT:.*$/m, '').trim()) }
    } catch (e) { toast((e as Error).message) } finally { setAiBusy(false) }
  }
  async function rate() {
    setAiBusy(true)
    try {
      const lines = valid.map((l) => map.get(l.itemId)!).map((i) => `${i.name} (${i.category}, ${i.color}, ${i.pattern}, ${i.fit})`).join('\n')
      setReview((await ask('Du bist ein ehrlicher, freundlicher Stylist. Bewerte dieses Outfit auf Deutsch in max. 5 Sätzen: Was funktioniert, was würdest du ändern (Farben, Proportionen, Accessoire)? Berücksichtige den Anlass, falls genannt.', [{ role: 'user', content: `Outfit${o.occasion ? ` für Anlass ${o.occasion}` : ''}:\n${lines}\nFarbscore der App: ${score}/100` }], 400)).text)
    } catch (e) { toast((e as Error).message) } finally { setAiBusy(false) }
  }
  const bySlot = (s: string) => (items ?? []).filter((i) => slotOf(i.category) === s && i.status === 'clean')
  return (
    <Page title="Builder" eyebrow={o.id ? 'Outfit bearbeiten' : 'Neues Outfit'} action={<button className="btn" onClick={() => nav('/outfits')}>Zurück</button>}>
      <input className="field mb-3 display text-xl" aria-label="Outfit-Name" value={o.name} onChange={(e) => setO({ ...o, name: e.target.value })} />
      <OutfitView layers={o.layers} items={map} doll={useDoll ? doll : undefined} selected={sel} onSelect={setSel} onChange={mode[0] === 'Collage' ? setLayers : undefined} />
      <div className="flex items-center gap-3 my-3" role="status" aria-live="polite">
        <div className="relative size-14 shrink-0 grid place-items-center rounded-full display text-xl" style={{ background: `conic-gradient(var(--accent) ${score * 3.6}deg, var(--line) 0)` }}>
          <span className="absolute inset-1 rounded-full bg-bg grid place-items-center">{valid.length > 1 ? score : '–'}</span>
        </div>
        <ul className="text-xs text-muted space-y-0.5">{notes.slice(0, 3).map((n) => <li key={n}>{n}</li>)}</ul>
      </div>

      {cur && sel !== undefined && (
        <div className="rounded-2xl border border-line bg-card p-3 mb-4 grid grid-cols-2 gap-2 pop">
          <label className="text-xs col-span-2 flex items-center gap-2">Größe<input type="range" min={10} max={90} value={cur.s} onChange={(e) => patch({ s: +e.target.value })} className="flex-1" /></label>
          <label className="text-xs col-span-2 flex items-center gap-2">Drehen<input type="range" min={-180} max={180} value={cur.r} onChange={(e) => patch({ r: +e.target.value })} className="flex-1" /></label>
          <button className="btn" disabled={sel === o.layers.length - 1} onClick={() => { const a = [...o.layers]; [a[sel], a[sel + 1]] = [a[sel + 1], a[sel]]; setLayers(a); setSel(sel + 1) }}>Nach vorn</button>
          <button className="btn" disabled={sel === 0} onClick={() => { const a = [...o.layers]; [a[sel], a[sel - 1]] = [a[sel - 1], a[sel]]; setLayers(a); setSel(sel - 1) }}>Nach hinten</button>
          <button className="btn col-span-2 text-red-600" onClick={() => { setLayers(o.layers.filter((_, i) => i !== sel)); setSel(undefined) }}>Teil entfernen</button>
        </div>
      )}

      <Chips options={doll ? ['Collage', 'Schnell', 'Puppe'] : ['Collage', 'Schnell']} value={useDoll ? [...mode, 'Puppe'] : mode} onChange={(v) => { setUseDoll(v.includes('Puppe')); setMode([v.filter((x) => x !== 'Puppe').find((x) => x !== mode[0]) ?? mode[0]]) }} multi />
      <div className="h-4" />
      {mode[0] === 'Schnell' ? (
        SLOTS.map((s) => bySlot(s).length ? (
          <Section key={s} title={s}>
            <div className="flex gap-2 overflow-x-auto noscroll snap-x snap-mandatory -mx-4 px-4">
              {bySlot(s).map((i) => { const on = o.layers.some((l) => l.itemId === i.id); return (
                <button key={i.id} aria-pressed={on} aria-label={i.name} onClick={() => setLayers(on ? o.layers.filter((l) => l.itemId !== i.id) : withItem(o.layers, i, map))} className={`snap-center shrink-0 w-24 rounded-2xl border-2 bg-card ${on ? 'border-accent' : 'border-line'}`}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square p-1.5" /></button>) })}
            </div>
          </Section>) : null)
      ) : (
        <Section title="Aus dem Schrank hinzufügen">
          <div className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4">
            {(items ?? []).filter((i) => i.status === 'clean').map((i) => (
              <button key={i.id} aria-label={`${i.name} hinzufügen`} onClick={() => { const L = withItem(o.layers, i, map); setLayers(L); setSel(L.length - 1) }} className="shrink-0 w-20 rounded-xl border border-line bg-card"><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square p-1" /></button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Überrasch mich">
        <Chips options={t.seasons} value={filt.season} onChange={(season) => setFilt({ ...filt, season })} />
        <div className="h-2" /><Chips options={t.occasions} value={filt.occasion} onChange={(occasion) => setFilt({ ...filt, occasion })} />
        <button className="btn btn-primary w-full mt-3" onClick={() => { setLayers(randomOutfit(items ?? [], { season: filt.season[0], occasion: filt.occasion[0], cold: filt.season[0] === 'Winter' || filt.season[0] === 'Herbst', seed: sel !== undefined ? map.get(o.layers[sel]?.itemId) : undefined })); setSel(undefined) }}>Würfeln{sel !== undefined ? ' (mit gewähltem Teil)' : ''}</button>
      </Section>

      {valid.length > 0 && Object.keys(sug).length > 0 && (
        <Section title="Vervollständige mein Outfit">
          {Object.entries(sug).map(([s, list]) => (
            <div key={s} className="mb-2"><p className="text-xs text-muted mb-1">{s} passt:</p>
              <div className="flex gap-2">{list!.map((i) => <button key={i.id} aria-label={`${i.name} hinzufügen`} className="w-16 rounded-xl border border-line bg-card" onClick={() => setLayers(withItem(o.layers, i, map))}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square p-1" /></button>)}</div></div>
          ))}
        </Section>
      )}

      {ai && <Section title="✦ KI">
        <form className="flex gap-2 mb-3" onSubmit={(e) => { e.preventDefault(); void fromText() }}>
          <input className="field flex-1" aria-label="Look beschreiben" placeholder="Beschreibe den Look, z. B. Dark Academia, aber sommerlich" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <button className="btn btn-primary" disabled={aiBusy || !desc.trim()}>{aiBusy ? '…' : 'Los'}</button></form>
        <button className="btn w-full" disabled={aiBusy || valid.length < 2} onClick={() => void rate()}>Dieses Outfit bewerten lassen</button>
        {review && <p className="card p-4 mt-3 text-sm whitespace-pre-wrap pop">{review}</p>}
      </Section>}

      <Section title="Details">
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">Anlass</span><select className="field" value={o.occasion ?? ''} onChange={(e) => setO({ ...o, occasion: e.target.value })}><option value="">–</option>{t.occasions.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label><span className="label">Jahreszeit</span><select className="field" value={o.season ?? ''} onChange={(e) => setO({ ...o, season: e.target.value })}><option value="">–</option>{t.seasons.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label><span className="label">Stimmung</span><select className="field" value={o.mood ?? ''} onChange={(e) => setO({ ...o, mood: e.target.value })}><option value="">–</option>{t.moods.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label><span className="label">Tags</span><input className="field" defaultValue={o.tags.join(', ')} onBlur={(e) => setO({ ...o, tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></label>
        </div>
        <textarea className="field py-2 mt-2" rows={2} placeholder="Notizen" value={o.notes ?? ''} onChange={(e) => setO({ ...o, notes: e.target.value })} />
        <label className="flex items-center gap-3 text-sm mt-3"><input type="checkbox" className="size-5" checked={o.fav} onChange={(e) => setO({ ...o, fav: e.target.checked })} />Favorit</label>
      </Section>

      {msg && <p role="status" className="rounded-xl bg-accent/15 p-3 text-sm mb-3">{msg}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-primary col-span-2" onClick={() => void save()} disabled={!valid.length}>Speichern</button>
        <button className="btn" onClick={() => void wearToday()} disabled={!valid.length}>Heute getragen</button>
        <button className="btn" onClick={() => void dup()} disabled={!o.id}>Duplizieren</button>
        <button className="btn" onClick={() => void share('1:1')} disabled={!valid.length}>Bild 1:1</button>
        <button className="btn" onClick={() => void share('9:16')} disabled={!valid.length}>Story 9:16</button>
        <label className="col-span-2 flex items-center gap-3 text-sm"><input type="checkbox" className="size-5" checked={wm} onChange={(e) => setWm(e.target.checked)} />Wasserzeichen</label>
        {o.id && <button className="btn col-span-2 text-red-600" onClick={() => void del()}>Outfit löschen</button>}
      </div>
    </Page>
  )
}
