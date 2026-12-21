import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { JEWEL_TYPES, t } from '../i18n/de'
import { db, type Item } from '../lib/db'
import { colorName } from '../lib/color'
import { Chips, Page, Section, Swatch, Thumb } from '../components/ui'
import { cutout, processPhoto, resize } from '../lib/image'
import { ask, ITEM_SYSTEM, parseItemJson, toJpegBase64 } from '../lib/ai'
import { useCategories, useSetting } from '../lib/hooks'
import { haptic, toast } from '../lib/toast'

export default function ItemPage() {
  const id = Number(useParams().id)
  const nav = useNavigate()
  const stored = useLiveQuery(() => db.items.get(id), [id])
  const outfits = useLiveQuery(() => db.outfits.filter((o) => o.layers.some((l) => l.itemId === id)).toArray(), [id])
  const jewels = useLiveQuery(() => db.items.filter((i) => !i.deletedAt && i.category === 'Schmuck' && i.id !== id).toArray(), [id])
  const [it, setIt] = useState<Item>()
  const [msg, setMsg] = useState<string>()
  const categories = useCategories()
  const [key] = useSetting('apiKey', ''); const [consent] = useSetting('aiConsent', false)
  useEffect(() => { if (stored && !it) setIt(stored) }, [stored, it])
  if (!it) return <Page title="…"><p className="text-muted">Lädt …</p></Page>

  const set = <K extends keyof Item>(k: K, v: Item[K]) => { setIt({ ...it, [k]: v }); void db.items.update(id, { [k]: v } as Partial<Item>) }
  const num = (s: string) => (s === '' ? undefined : Number(s.replace(',', '.')))
  const cpw = it.price && it.wornCount ? (it.price / it.wornCount).toFixed(2) : null

  async function fixBg() {
    setMsg('Hintergrund wird entfernt …')
    const r = await cutout(it!.img, true)
    if (!r.ok) return setMsg('Das Freistellen hat nicht geklappt (Modell braucht beim ersten Mal Internet). Das Original bleibt erhalten.')
    const img = await resize(r.blob, 900, 'image/png'); const thumb = await resize(img, 320, 'image/webp')
    await db.items.update(id, { img, thumb, orig: undefined }); setIt({ ...it!, img, thumb, orig: undefined }); setMsg(undefined)
  }
  async function aiFill() {
    setMsg('KI analysiert das Foto …')
    try {
      const r = await ask(ITEM_SYSTEM, [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toJpegBase64(it!.img, 512) } }, { type: 'text', text: 'Analysiere dieses Teil.' }] }], 400)
      const p = parseItemJson(r.text)
      if (!p) return setMsg('Die KI-Antwort war nicht lesbar. Nichts wurde geändert.')
      await db.items.update(id, p); setIt({ ...it!, ...p }); setMsg(`Ausgefüllt: ${Object.keys(p).join(', ')} (${r.usage.input + r.usage.output} Tokens). Bitte kurz prüfen.`)
    } catch (e) { setMsg((e as Error).message) }
  }
  async function togglePair(o: Item) {
    const has = it!.pairedWith?.includes(o.id!)
    const mine = has ? it!.pairedWith!.filter((x) => x !== o.id) : [...(it!.pairedWith ?? []), o.id!]
    const theirs = has ? (o.pairedWith ?? []).filter((x) => x !== id) : [...new Set([...(o.pairedWith ?? []), id])]
    await db.items.update(id, { pairedWith: mine }); await db.items.update(o.id!, { pairedWith: theirs }); setIt({ ...it!, pairedWith: mine })
  }
  async function wear() {
    const patch = { wornCount: it!.wornCount + 1, lastWorn: Date.now() }
    await db.items.update(id, patch); setIt({ ...it!, ...patch }); haptic(15)
    toast(`Eingetragen: ${it!.name} (${patch.wornCount}×)`, () => { const back = { wornCount: it!.wornCount, lastWorn: it!.lastWorn }; void db.items.update(id, back); setIt((x) => x && { ...x, ...back }) })
  }
  async function trash() {
    await db.items.update(id, { deletedAt: Date.now() }); nav('/')
    toast(`„${it!.name}“ im Papierkorb (30 Tage)`, () => void db.items.update(id, { deletedAt: undefined }))
  }

  return (
    <Page title={it.name} eyebrow={`${it.category}${it.brand ? ' · ' + it.brand : ''}`} action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <div className="card checker relative mb-4 overflow-hidden">
        <Thumb blob={it.img} alt={`${it.name}, ${colorName(it.color)}`} className="w-full aspect-square p-6" />
        <button aria-label={it.fav ? 'Favorit entfernen' : 'Als Favorit markieren'} aria-pressed={it.fav} onClick={() => set('fav', !it.fav)} className="absolute top-2 right-2 size-11 text-2xl text-accent">{it.fav ? '★' : '☆'}</button>
      </div>
      {msg && <p role="status" className="rounded-xl bg-accent/15 p-3 text-sm mb-4">{msg}</p>}
      <div className="grid grid-cols-3 gap-2 text-center mb-6">
        {[[it.wornCount, 'mal getragen'], [cpw ? `${cpw} €` : '–', 'pro Tragen'], [it.lastWorn ? new Date(it.lastWorn).toLocaleDateString('de') : '–', 'zuletzt']].map(([v, l]) => (
          <div key={l as string} className="card py-3"><p className="display text-xl">{v}</p><p className="text-[11px] text-muted">{l}</p></div>
        ))}
      </div>
      <div className="flex gap-2 mb-6"><button className="btn btn-primary flex-1" onClick={wear}>Heute getragen</button><button className="btn" onClick={fixBg}>Neu freistellen</button></div>
      <Link to={`/foto/${id}`} className="btn w-full mb-6">Foto bearbeiten: drehen, Farbe, Hintergrund</Link>
      <Views id={id} />
      {key && consent && <button className="btn w-full mb-6" onClick={() => void aiFill()}>✦ Mit KI ausfüllen</button>}

      <Section title="Basis">
        <input className="field mb-2" aria-label="Name" value={it.name} onChange={(e) => set('name', e.target.value)} />
        <Chips options={categories} value={[it.category]} onChange={(v) => v[0] && set('category', v[0])} />
        <div className="grid grid-cols-2 gap-2 mt-3">
          <label><span className="label">Marke</span><input className="field" value={it.brand ?? ''} onChange={(e) => set('brand', e.target.value)} /></label>
          <label><span className="label">Größe</span><input className="field" value={it.size ?? ''} onChange={(e) => set('size', e.target.value)} /></label>
          <label><span className="label">Material</span><input className="field" value={it.material ?? ''} onChange={(e) => set('material', e.target.value)} /></label>
          <label><span className="label">Unterkategorie</span><input className="field" value={it.sub ?? ''} onChange={(e) => set('sub', e.target.value)} /></label>
        </div>
      </Section>

      <Section title={`Farbe: ${colorName(it.color)} (${it.color})`}>
        <div className="flex flex-wrap items-center gap-3">
          {it.colors.map((c) => <button key={c} aria-label={`Hauptfarbe ${colorName(c)}`} aria-pressed={c === it.color} onClick={() => set('color', c)} className={`rounded-full p-1 border-2 ${c === it.color ? 'border-fg' : 'border-transparent'}`}><Swatch hex={c} size={36} /></button>)}
          <label className="text-xs text-muted flex items-center gap-2">Eigene<input type="color" aria-label="Eigene Farbe wählen" value={it.color} onChange={(e) => { const c = e.target.value; setIt({ ...it, color: c, colors: [c, ...it.colors.filter((x) => x !== c)].slice(0, 4) }); void db.items.update(id, { color: c, colors: [c, ...it.colors.filter((x) => x !== c)].slice(0, 4) }) }} className="size-11" /></label>
        </div>
        <p className="text-xs text-muted mt-2">Tippe eine erkannte Farbe an, um sie zur Hauptfarbe zu machen. Nebenfarben: {it.colors.slice(1).map(colorName).join(', ') || '–'}</p>
      </Section>

      <Section title="Muster & Passform"><Chips options={t.patterns} value={[it.pattern]} onChange={(v) => v[0] && set('pattern', v[0])} /><div className="h-2" /><Chips options={t.fits} value={[it.fit]} onChange={(v) => v[0] && set('fit', v[0])} /></Section>
      <Section title="Jahreszeiten"><Chips multi options={t.seasons} value={it.seasons} onChange={(v) => set('seasons', v)} /></Section>
      <Section title="Anlässe"><Chips multi options={t.occasions} value={it.occasions} onChange={(v) => set('occasions', v)} /></Section>
      <Section title="Status"><Chips options={Object.values(t.statuses)} value={[t.statuses[it.status]]} onChange={(v) => { const k = Object.keys(t.statuses).find((x) => t.statuses[x] === v[0]); if (k) { set('status', k as Item['status']); if (k === 'lent' && it.status !== 'lent') set('lentAt', Date.now()) } }} />
        {it.status === 'lent' && <label className="block mt-3"><span className="label">Verliehen an</span><input className="field" value={it.lentTo ?? ''} onChange={(e) => set('lentTo', e.target.value)} placeholder="Name" /></label>}</Section>

      {it.category === 'Schmuck' && <>
        <Section title="Schmuck-Typ"><Chips options={JEWEL_TYPES} value={it.sub ? [it.sub] : []} onChange={(v) => set('sub', v[0])} /></Section>
        <Section title="Gehört zusammen mit">
          {(() => {
            const pairs = (jewels ?? []).filter((j) => it.pairedWith?.includes(j.id!)); const other = it.sub === 'Anhänger' ? 'Kette' : it.sub === 'Kette' ? 'Anhänger' : undefined
            const gone = pairs.filter((j) => j.status === 'broken' || j.status === 'lost')
            const alt = other ? (jewels ?? []).filter((j) => j.status === 'clean' && j.sub === other && !it.pairedWith?.includes(j.id!)) : []
            return (<>
              <div className="flex flex-wrap gap-2 mb-2">{pairs.map((j) => <button key={j.id} className="chip" onClick={() => void togglePair(j)} aria-label={`Verbindung zu ${j.name} lösen`}>{j.name}{j.status !== 'clean' ? ` (${t.statuses[j.status]})` : ''} ×</button>)}{!pairs.length && <p className="text-sm text-muted">Nichts verknüpft. Ein Anhänger ohne Kette ist völlig in Ordnung.</p>}</div>
              {(gone.length > 0 || (other && !pairs.length)) && !!alt.length && <>
                <p className="text-sm mb-2">{gone.length ? `„${gone[0].name}“ ist ${t.statuses[gone[0].status].toLowerCase()}. Passt auch an:` : `Ohne ${other}. Passt an:`}</p>
                <ul className="flex gap-2 overflow-x-auto noscroll">{alt.map((j) => <li key={j.id}><button className="card p-1 w-20" aria-label={`Mit ${j.name} verbinden`} onClick={() => void togglePair(j)}><Thumb blob={j.thumb} alt={j.name} className="w-full aspect-square" /><span className="text-[10px] block truncate">{j.name}</span></button></li>)}</ul></>}
              <p className="label mt-4">Verknüpfen</p>
              <ul className="flex gap-2 overflow-x-auto noscroll">{(jewels ?? []).filter((j) => !it.pairedWith?.includes(j.id!)).map((j) => <li key={j.id}><button className="card p-1 w-16" aria-label={`Mit ${j.name} verknüpfen`} onClick={() => void togglePair(j)}><Thumb blob={j.thumb} alt={j.name} className="w-full aspect-square" /></button></li>)}</ul>
            </>)
          })()}
        </Section></>}
      {(it.status === 'broken' || it.status === 'lost') && <button className="btn w-full mb-6" onClick={() => { void db.wishlist.add({ name: `Ersatz: ${it.name}`, category: it.category, color: it.color, priority: 2 }); toast('Ersatz auf der Wunschliste') }}>Ersatz auf die Wunschliste</button>}

      <Section title="Kauf & Pflege">
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">Preis (€)</span><input className="field" inputMode="decimal" value={it.price ?? ''} onChange={(e) => set('price', num(e.target.value))} /></label>
          <label><span className="label">Kaufdatum</span><input type="date" className="field" value={it.boughtAt ?? ''} onChange={(e) => set('boughtAt', e.target.value)} /></label>
          <label><span className="label">Gekauft bei</span><input className="field" value={it.shop ?? ''} onChange={(e) => set('shop', e.target.value)} /></label>
          <label><span className="label">Zustand</span><select className="field" value={it.condition} onChange={(e) => set('condition', e.target.value)}>{t.conditions.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <label className="block mt-2"><span className="label">Pflegehinweise</span><input className="field" value={it.care ?? ''} onChange={(e) => set('care', e.target.value)} /></label>
        <label className="block mt-2"><span className="label">Tags (Komma getrennt, z. B. Urlaub, Arbeit)</span><input className="field" defaultValue={it.tags.join(', ')} onBlur={(e) => set('tags', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} /></label>
        <label className="block mt-2"><span className="label">Notizen</span><textarea className="field py-2" rows={3} value={it.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></label>
      </Section>

      <Section title="In Outfits">
        {outfits?.length ? <ul className="flex flex-wrap gap-2">{outfits.map((o) => <li key={o.id}><Link className="chip" to={`/outfit/${o.id}`}>{o.name}</Link></li>)}</ul> : <p className="text-sm text-muted">Noch in keinem Outfit.</p>}
      </Section>
      <div className="grid grid-cols-2 gap-2"><Link className="btn" to={`/kauf?item=${id}`}>Verkaufen …</Link><button className="btn text-red-600" onClick={trash}>Papierkorb</button></div>
    </Page>
  )
}

const VIEW_LABELS = ['Offen', 'Zu', 'Rückseite', 'Detail', 'Getragen']
/** Weitere Ansichten eines Teils (z. B. Weste offen und zu). */
function Views({ id }: { id: number }) {
  const views = useLiveQuery(() => db.views.where('itemId').equals(id).toArray(), [id]); const [label, setLabel] = useState(['Offen']); const [busy, setBusy] = useState(false)
  async function add(f?: File) {
    if (!f) return; setBusy(true)
    try { const p = await processPhoto(f, true); await db.views.add({ itemId: id, label: label[0], img: p.img }); toast(p.bgFailed ? 'Gespeichert, Freistellen ging nicht (Internet?)' : 'Ansicht gespeichert') } catch { toast('Foto konnte nicht verarbeitet werden') }
    setBusy(false)
  }
  return (
    <Section title="Weitere Ansichten">
      {!!views?.length && <ul className="flex gap-2 overflow-x-auto noscroll mb-3">{views.map((v) => <li key={v.id} className="shrink-0 w-40"><div className="card checker overflow-hidden"><Thumb blob={v.img} alt={v.label} className="w-full aspect-square p-2" /></div>
        <div className="flex items-center justify-between text-xs mt-1"><span>{v.label}</span><button className="underline min-h-11 px-2" aria-label={`Ansicht ${v.label} löschen`} onClick={() => { const c = { ...v }; void db.views.delete(v.id!); toast('Ansicht gelöscht', () => void db.views.add(c)) }}>Löschen</button></div></li>)}</ul>}
      <Chips options={VIEW_LABELS} value={label} onChange={(v) => v[0] && setLabel(v)} />
      <label className="btn w-full mt-2 cursor-pointer">{busy ? 'Wird freigestellt …' : `+ Foto „${label[0]}“`}<input type="file" accept="image/*" capture="environment" hidden disabled={busy} onChange={(e) => void add(e.target.files?.[0])} /></label>
    </Section>
  )
}
