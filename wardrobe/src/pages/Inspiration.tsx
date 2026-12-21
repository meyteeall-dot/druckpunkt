import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { t } from '../i18n/de'
import { db, type Inspo } from '../lib/db'
import { useAiReady, useItems } from '../lib/hooks'
import { ask, parseOutfitIds, toJpegBase64, wardrobeText } from '../lib/ai'
import { toast } from '../lib/toast'
import { useNavigate } from 'react-router-dom'
import { withItem } from '../lib/outfit'
import type { Layer } from '../lib/db'
import { extractColors, resize, useBlobUrl } from '../lib/image'
import { colorDistance, colorName } from '../lib/color'
import { slotOf, type Slot } from '../lib/outfit'
import { Chips, Empty, Page, Section, Swatch, Thumb } from '../components/ui'

const REBUILD: Slot[] = ['Oberteil', 'Unten', 'Jacke', 'Schuhe']

function Rebuild({ inspo }: { inspo: Inspo }) {
  const items = useItems()
  const [added, setAdded] = useState<string[]>([])
  const rows = REBUILD.map((slot) => {
    const cand = (items ?? []).filter((i) => slotOf(i.category) === slot && i.status === 'clean')
      .map((i) => ({ i, d: Math.min(...inspo.colors.map((c) => colorDistance(c, i.color))) })).sort((a, b) => a.d - b.d)
    return { slot, best: cand[0] }
  })
  return (
    <div className="mt-3">
      <p className="label">Mit deinem Schrank nachbauen</p>
      <ul className="grid grid-cols-4 gap-2">
        {rows.map(({ slot, best }) => (
          <li key={slot} className="text-center text-[11px]">
            {best && best.d < 110 ? <><Thumb blob={best.i.thumb} alt={best.i.name} className="w-full aspect-square rounded-xl bg-card border border-line p-1" /><p className="truncate mt-1">{best.i.name}</p></>
              : <><div className="aspect-square rounded-xl border border-dashed border-line grid place-items-center text-muted">fehlt</div>
                <button className="underline min-h-11" disabled={added.includes(slot)} onClick={() => { void db.wishlist.add({ name: `${slot} ähnlich dem Look`, priority: 2, color: inspo.colors[0] }); setAdded([...added, slot]) }}>{added.includes(slot) ? '✓ Wunschliste' : '+ Wunschliste'}</button></>}
            <p className="text-muted">{slot}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

function AiTools({ inspo }: { inspo: Inspo }) {
  const items = useItems(); const nav = useNavigate(); const [busy, setBusy] = useState<string>(); const [txt, setTxt] = useState<string>()
  const img = async () => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: await toJpegBase64(inspo.img, 768) } })
  async function tags() {
    setBusy('a')
    try {
      const r = await ask(`Du analysierst ein Outfit-Foto. Antworte NUR mit JSON: {"styles": bis zu 3 aus [${t.styles.join(', ')}], "beschreibung": ein Satz auf Deutsch}`, [{ role: 'user', content: [await img(), { type: 'text', text: 'Analysiere den Stil.' }] }], 250)
      const j = JSON.parse(r.text.match(/\{[\s\S]*\}/)?.[0] ?? '{}'); const st = (Array.isArray(j.styles) ? j.styles : []).filter((x: string) => (t.styles as readonly string[]).includes(x))
      if (st.length) await db.inspirations.update(inspo.id!, { tags: [...new Set([...inspo.tags, ...st])] }); setTxt(String(j.beschreibung ?? '') || undefined)
    } catch (e) { toast((e as Error).message) } finally { setBusy(undefined) }
  }
  async function rebuild() {
    setBusy('b'); const map = new Map((items ?? []).map((i) => [i.id!, i]))
    try {
      const r = await ask(`Du baust ein Outfit auf einem Foto aus dem Schrank der Person nach. Schrank (id|Name|Kategorie|Hex|Jahreszeiten|Anlässe):\n${wardrobeText(items ?? [])}\n\nWähle die ähnlichsten Teile (höchstens eins je Kategorie). Erkläre auf Deutsch in 2 Sätzen, was passt und was fehlt. Schließe mit einer eigenen Zeile "OUTFIT: id,id,id".`, [{ role: 'user', content: [await img(), { type: 'text', text: 'Baue diesen Look mit meinem Schrank nach.' }] }], 500)
      const ids = parseOutfitIds(r.text, new Set(map.keys())); let L: Layer[] = []; for (const id of ids) L = withItem(L, map.get(id)!, map)
      setTxt(r.text.replace(/^\s*OUTFIT:.*$/m, '').trim())
      if (L.length) { const nid = await db.outfits.add({ name: 'Nachgebaut', tags: ['Inspiration', 'KI'], fav: false, layers: L, createdAt: Date.now() }); toast('Outfit angelegt', () => void db.outfits.delete(nid)); nav(`/outfit/${nid}`) }
    } catch (e) { toast((e as Error).message) } finally { setBusy(undefined) }
  }
  return (<div className="mt-3 space-y-2"><div className="grid grid-cols-2 gap-2"><button className="btn" disabled={!!busy} onClick={() => void tags()}>{busy === 'a' ? '…' : '✦ Stil erkennen'}</button><button className="btn" disabled={!!busy} onClick={() => void rebuild()}>{busy === 'b' ? '…' : '✦ KI-Nachbau'}</button></div>{txt && <p className="text-sm card p-3 pop">{txt}</p>}</div>)
}

function Card({ x, open, onOpen }: { x: Inspo; open: boolean; onOpen: () => void }) {
  const u = useBlobUrl(x.img); const aiReady = useAiReady()
  return (
    <li className={open ? 'col-span-2' : ''}>
      <button className="block w-full text-left" onClick={onOpen} aria-expanded={open}><img src={u} alt={`Inspiration mit ${x.colors.slice(0, 2).map(colorName).join(' und ')}`} className="w-full rounded-3xl border border-line object-cover aspect-[3/4] card" /></button>
      {open && <div className="pop mt-2">
        <div className="flex gap-2 items-center">{x.colors.map((c) => <Swatch key={c} hex={c} size={30} label={colorName(c)} />)}<span className="text-xs text-muted">Die Palette dieses Looks</span></div>
        <div className="mt-2"><Chips multi options={t.styles} value={x.tags} onChange={(tags) => db.inspirations.update(x.id!, { tags })} /></div>
        <Rebuild inspo={x} />
        {aiReady && <AiTools inspo={x} />}
        <button className="btn w-full mt-3 text-red-600" onClick={() => { const copy = x; void db.inspirations.delete(x.id!); toast('Inspiration gelöscht', () => void db.inspirations.put(copy)) }}>Löschen</button>
      </div>}
    </li>
  )
}

export default function Inspiration() {
  const list = useLiveQuery(() => db.inspirations.orderBy('createdAt').reverse().toArray(), [])
  const [open, setOpen] = useState<number>()
  const [msg, setMsg] = useState<string>()
  const ref = useRef<HTMLInputElement>(null)
  async function add(files: Iterable<File>) {
    for (const f of files) {
      try { const img = await resize(f, 1000); await db.inspirations.add({ img, colors: await extractColors(img, 5), tags: [], createdAt: Date.now() }) }
      catch { setMsg('Das Bild konnte nicht gespeichert werden.') }
    }
  }
  useEffect(() => { // Einfügen aus der Zwischenablage
    const h = (e: ClipboardEvent) => { const fs = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/')); if (fs.length) void add(fs) }
    window.addEventListener('paste', h); return () => window.removeEventListener('paste', h)
  }, [])
  const counts = t.styles.map((s) => [s, (list ?? []).filter((x) => x.tags.includes(s)).length] as const).filter(([, n]) => n)
  const total = counts.reduce((a, [, n]) => a + n, 0)

  return (
    <Page title="Inspiration" eyebrow="Looks sammeln" action={<button className="btn btn-primary" onClick={() => ref.current?.click()}>+ Bild</button>}>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => { void add(e.target.files ?? []); e.target.value = '' }} />
      <p className="text-sm text-muted mb-4">Lade Screenshots hoch oder füge sie aus der Zwischenablage ein. Tippe ein Bild an, um es mit deinem Schrank nachzubauen.</p>
      {msg && <p role="alert" className="rounded-xl bg-accent/15 p-3 text-sm mb-3">{msg}</p>}
      {total > 0 && <Section title="Dein Stil-Profil">{counts.map(([s, n]) => <div key={s} className="flex items-center gap-2 text-sm mb-1"><span className="w-28">{s}</span><div className="h-3 rounded-full bg-accent" style={{ width: `${(n / total) * 60}%` }} /><span className="text-xs text-muted">{Math.round((n / total) * 100)} %</span></div>)}</Section>}
      {list && !list.length && <Empty cat="Jacke" text="Noch keine Inspirationen. Lade Screenshots hoch oder füge sie aus der Zwischenablage ein." />}
      <ul className="grid grid-cols-2 gap-3">{(list ?? []).map((x) => <Card key={x.id} x={x} open={open === x.id} onOpen={() => setOpen(open === x.id ? undefined : x.id)} />)}</ul>
    </Page>
  )
}
