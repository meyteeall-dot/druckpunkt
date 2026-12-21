import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { t } from '../i18n/de'
import { db, exportAll, importAll, setSetting, wipeAll } from '../lib/db'
import { loadDemo } from '../lib/demo'
import { useItems, useSetting } from '../lib/hooks'
import { MODELS } from '../lib/ai'
import { Chips, Page, Section, Thumb } from '../components/ui'

const DAY = 864e5

export default function Profile() {
  const items = useItems()
  const trash = useLiveQuery(() => db.items.filter((i) => !!i.deletedAt).toArray(), [])
  const wishes = useLiveQuery(() => db.wishlist.toArray(), [])
  const [name, setName] = useSetting('name', '')
  const [theme, setTheme] = useSetting('theme', 'light')
  const [fs, setFs] = useSetting('fontSize', 16)
  const [styles] = useSetting<string[]>('styles', [])
  const [last] = useSetting<number>('lastBackup', 0)
  const [key, setKey] = useSetting('apiKey', '')
  const [consent, setConsent] = useSetting('aiConsent', false)
  const [model, setModel] = useSetting('aiModel', MODELS[0])
  const [msg, setMsg] = useState<string>()
  const file = useRef<HTMLInputElement>(null)

  const act = items ?? []
  const value = act.reduce((s, i) => s + (i.price ?? 0), 0)
  const priced = act.filter((i) => i.price && i.wornCount)
  const avg = priced.length ? priced.reduce((s, i) => s + i.price! / i.wornCount, 0) / priced.length : 0
  const top = [...act].sort((a, b) => b.wornCount - a.wornCount).slice(0, 3)
  const never = act.filter((i) => !i.wornCount)
  const brands = Object.entries(act.reduce<Record<string, number>>((m, i) => (i.brand ? { ...m, [i.brand]: (m[i.brand] ?? 0) + 1 } : m), {})).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const forgotten = act.filter((i) => i.lastWorn && Date.now() - i.lastWorn > 90 * DAY).slice(0, 5)

  async function backup() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(await exportAll()); a.download = `wardrobe-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    await setSetting('lastBackup', Date.now()); setMsg('Sicherung gespeichert.')
  }
  async function restore(f?: File) {
    if (!f || !confirm('Alle aktuellen Daten werden durch die Sicherung ersetzt. Fortfahren?')) return
    try { await importAll(f); setMsg('Wiederhergestellt.') } catch (e) { setMsg('Fehler: ' + (e as Error).message) }
  }
  return (
    <Page title={name ? `Hallo, ${name}` : 'Profil'}>
      {Date.now() - last > 30 * DAY && act.some((i) => !i.tags.includes('demo')) && <p className="rounded-xl bg-accent/15 p-3 text-sm mb-5">Letzte Sicherung: {last ? new Date(last).toLocaleDateString('de') : 'noch nie'}. Sichere deine Daten unten.</p>}
      {msg && <p role="status" className="rounded-xl bg-accent/15 p-3 text-sm mb-5">{msg}</p>}

      <Section title="Statistik">
        <div className="grid grid-cols-2 gap-2 mb-3">
          {[[act.length, 'Teile'], [`${value.toFixed(0)} €`, 'Gesamtwert'], [avg ? `${avg.toFixed(2)} €` : '–', '⌀ pro Tragen'], [never.length, 'nie getragen']].map(([v, l]) => <div key={l as string} className="rounded-2xl border border-line bg-card p-3"><p className="font-display text-2xl">{v}</p><p className="text-xs text-muted">{l}</p></div>)}
        </div>
        {!!top.length && <p className="text-sm mb-1"><b>Meistgetragen:</b> {top.map((i) => `${i.name} (${i.wornCount}×)`).join(', ')}</p>}
        {!!brands.length && <p className="text-sm mb-1"><b>Lieblingsmarken:</b> {brands.map(([b, n]) => `${b} (${n})`).join(', ')}</p>}
        {!!forgotten.length && <p className="text-sm"><b>Vergessen (&gt; 90 Tage):</b> {forgotten.map((i) => i.name).join(', ')}. Kombiniere sie neu oder sortiere aus.</p>}
      </Section>

      <Section title="Darstellung">
        <Chips options={['Hell', 'Dunkel']} value={[theme === 'dark' ? 'Dunkel' : 'Hell']} onChange={(v) => v[0] && setTheme(v[0] === 'Dunkel' ? 'dark' : 'light')} />
        <label className="flex items-center gap-3 text-sm mt-3">Schriftgröße<input type="range" min={14} max={22} value={fs} onChange={(e) => setFs(+e.target.value)} className="flex-1" /></label>
        <label className="block mt-3"><span className="label">Name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <p className="text-sm text-muted mt-2">Stile: {styles.join(', ') || '–'}</p>
      </Section>

      <Section title="KI (optional)">
        <p className="text-sm text-muted mb-3">Mit eigenem Anthropic-API-Key: Foto-Analyse, Stylist-Chat, Outfit-Feedback. Ohne Key funktioniert alles andere weiter. Der Key bleibt nur auf diesem Gerät und ist nicht in der Sicherung.</p>
        <label><span className="label">API-Key</span><input className="field" type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value.trim())} /></label>
        <label className="flex items-start gap-3 text-sm mt-3"><input type="checkbox" className="size-5 mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>Ich verstehe: Bei KI-Funktionen werden Fotos (verkleinert) bzw. meine Schrankliste (nur Namen, Kategorien, Farben) an Anthropic gesendet. Sonst verlässt nichts das Gerät.</span></label>
        <div className="mt-3"><span className="label">Modell (Haiku: günstiger, Sonnet: klüger)</span><Chips options={MODELS} value={[model]} onChange={(v) => v[0] && setModel(v[0])} /></div>
        <p className="text-xs text-muted mt-2">Kosten: Nach jeder Anfrage siehst du die verbrauchten Tokens, vorher eine Schätzung. Preise findest du bei Anthropic.</p>
      </Section>

      <Section title="Wunschliste">
        {!wishes?.length ? <p className="text-sm text-muted">Leer. Fehlende Teile aus Inspirationen landen hier.</p> : wishes.map((w) => <div key={w.id} className="flex items-center gap-2 text-sm"><span className="flex-1">{w.name}</span><button className="underline min-h-11 px-2" onClick={() => db.wishlist.delete(w.id!)}>Entfernen</button></div>)}
      </Section>

      <Section title={`Papierkorb (${trash?.length ?? 0}) – 30 Tage`}>
        {trash?.map((i) => <div key={i.id} className="flex items-center gap-3"><Thumb blob={i.thumb} alt={i.name} className="size-12" /><span className="flex-1 text-sm truncate">{i.name}</span><button className="underline min-h-11 px-2" onClick={() => db.items.update(i.id!, { deletedAt: undefined })}>Zurückholen</button></div>)}
      </Section>

      <Section title="Daten">
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={() => void backup()}>Sichern (JSON)</button>
          <button className="btn" onClick={() => file.current?.click()}>Wiederherstellen</button>
          <button className="btn col-span-2" onClick={async () => { await loadDemo(); setMsg('Demo-Schrank geladen.') }}>Demo-Schrank hinzufügen</button>
          <button className="btn col-span-2 text-red-600" onClick={async () => { if (confirm('Wirklich ALLE Daten löschen? Das geht nicht rückgängig (außer du hast eine Sicherung).') && confirm('Letzte Rückfrage: alles löschen?')) { await wipeAll(); location.reload() } }}>Alle Daten löschen</button>
        </div>
        <input ref={file} type="file" accept="application/json" hidden onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = '' }} />
        <p className="text-xs text-muted mt-3">Alles bleibt auf diesem Gerät. Fotos werden nirgends hochgeladen.</p>
      </Section>
    </Page>
  )
}
