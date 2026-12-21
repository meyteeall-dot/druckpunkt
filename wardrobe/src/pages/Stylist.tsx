import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { useItems, useSetting } from '../lib/hooks'
import { ask, estimateTokens, FEEDBACK_SYSTEM, parseOutfitIds, STYLIST_SYSTEM, toJpegBase64, type Msg } from '../lib/ai'
import { defaultLayer, withItem } from '../lib/outfit'
import { Page, Thumb } from '../components/ui'
import type { Layer } from '../lib/db'

const IDEAS = ['Was ziehe ich zum Date im Herbst an?', 'Dark Academia, aber sommerlich', 'Was fehlt mir im Schrank?']
interface Line { role: 'user' | 'assistant'; text: string; image?: string; usage?: number }

export default function Stylist() {
  const items = useItems(); const nav = useNavigate()
  const [key] = useSetting('apiKey', ''); const [consent] = useSetting('aiConsent', false)
  const [name] = useSetting('name', ''); const [styles] = useSetting<string[]>('styles', [])
  const [log, setLog] = useState<Line[]>([]); const [txt, setTxt] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string>()
  const photo = useRef<HTMLInputElement>(null)
  const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const ready = !!key && consent

  async function send(text: string, image?: Blob) {
    if (busy || (!text.trim() && !image)) return
    setErr(undefined); setBusy(true)
    const shown: Line = { role: 'user', text: text || 'Wie wirkt mein Outfit?', image: image ? URL.createObjectURL(image) : undefined }
    const next = [...log, shown]; setLog(next); setTxt('')
    try {
      // Fotos gehen nur mit Einzelanfrage raus (Feedback); der Chat selbst bleibt reiner Text.
      const msgs: Msg[] = image
        ? [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toJpegBase64(image) } }, { type: 'text', text: text || 'Wie wirkt mein Outfit?' }] }]
        : next.filter((l) => !l.image).map((l) => ({ role: l.role, content: l.text }))
      const system = image ? FEEDBACK_SYSTEM : STYLIST_SYSTEM(items ?? [], name, styles)
      const r = await ask(system, msgs, 700)
      setLog([...next, { role: 'assistant', text: r.text, usage: r.usage.input + r.usage.output }])
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const estimate = estimateTokens(STYLIST_SYSTEM(items ?? [], name, styles), [{ role: 'user', content: txt || ' ' }, ...log.map((l) => ({ role: l.role, content: l.text }))])

  async function toBuilder(ids: number[]) {
    let layers: Layer[] = []
    for (const id of ids) { const it = map.get(id); if (it) layers = withItem(layers, it, map) }
    const nid = await db.outfits.add({ name: 'Stylist-Vorschlag', tags: ['KI'], fav: false, layers: layers.length ? layers : ids.flatMap((i) => map.get(i) ? [defaultLayer(map.get(i)!)] : []), createdAt: Date.now() })
    nav(`/outfit/${nid}`)
  }

  function Bubble({ l }: { l: Line }) {
    const ids = l.role === 'assistant' ? parseOutfitIds(l.text, new Set(map.keys())) : []
    const body = l.text.replace(/^\s*OUTFIT:.*$/m, '').trim()
    const named = l.role === 'assistant' ? [...map.values()].filter((i) => body.toLowerCase().includes(i.name.toLowerCase())) : []
    return (
      <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${l.role === 'user' ? 'ml-auto bg-fg text-bg' : 'bg-card border border-line'}`}>
        {l.image && <img src={l.image} alt="Dein Foto" className="rounded-xl mb-2 max-h-48" />}
        {body}
        {!!named.length && <div className="flex gap-2 mt-3 flex-wrap">{named.slice(0, 6).map((i) => <Link key={i.id} to={`/item/${i.id}`} aria-label={i.name}><Thumb blob={i.thumb} alt={i.name} className="size-14 rounded-xl border border-line bg-bg p-0.5" /></Link>)}</div>}
        {!!ids.length && <button className="btn btn-primary w-full mt-3" onClick={() => void toBuilder(ids)}>Im Builder öffnen</button>}
        {l.usage ? <p className="text-[10px] opacity-60 mt-2">{l.usage} Tokens</p> : null}
      </div>
    )
  }

  return (
    <Page title="Stylist" action={<button className="btn" onClick={() => nav('/outfits')}>Zurück</button>}>
      {!ready ? (
        <div className="rounded-2xl border border-line bg-card p-5 text-sm space-y-3">
          <p>Der Stylist braucht deinen eigenen Anthropic-API-Key und deine Zustimmung. Alles andere in der App läuft auch ohne.</p>
          <Link to="/profil" className="btn btn-primary">Im Profil aktivieren</Link>
        </div>
      ) : (<>
        <div className="space-y-3 mb-4" aria-live="polite">
          {!log.length && <div className="flex flex-wrap gap-2">{IDEAS.map((q) => <button key={q} className="chip h-auto py-2 text-left" onClick={() => void send(q)}>{q}</button>)}</div>}
          {log.map((l, i) => <Bubble key={i} l={l} />)}
          {busy && <p role="status" className="text-sm text-muted">Der Stylist überlegt …</p>}
          {err && <p role="alert" className="text-sm rounded-xl bg-accent/15 p-3">{err}</p>}
        </div>
        <form className="sticky bottom-20 flex gap-2 bg-bg py-2" onSubmit={(e) => { e.preventDefault(); void send(txt) }}>
          <button type="button" className="btn px-4" aria-label="Foto von mir im Outfit senden" onClick={() => photo.current?.click()}>📷</button>
          <input className="field flex-1" aria-label="Nachricht" placeholder="Frag deinen Stylisten …" value={txt} onChange={(e) => setTxt(e.target.value)} />
          <button className="btn btn-primary" disabled={busy || !txt.trim()}>Senden</button>
        </form>
        <p className="text-[11px] text-muted">Schätzung dieser Anfrage: ~{estimate} Eingabe-Tokens. Gesendet werden Namen, Kategorien und Farben deiner sauberen Teile, keine Fotos. 📷 sendet ein Foto (verkleinert) einmalig zur Bewertung.</p>
        <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f && confirm('Dieses Foto verkleinert an Anthropic senden?')) void send(txt, f) }} />
      </>)}
    </Page>
  )
}
