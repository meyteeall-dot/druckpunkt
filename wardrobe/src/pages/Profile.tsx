import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { t } from '../i18n/de'
import { db, exportAll, importAll, setSetting, wipeAll } from '../lib/db'
import { loadDemo } from '../lib/demo'
import { useItems, useSetting } from '../lib/hooks'
import { MODELS } from '../lib/ai'
import { colorName } from '../lib/color'
import { removeBg, resize } from '../lib/image'
import { toast } from '../lib/toast'
import { Chips, Page, Section, Stat, Swatch, Thumb } from '../components/ui'

const DAY = 864e5
const TOOLS: [string, string, string][] = [
  ['/planer', 'Planer', 'Wetter, Packliste, Anlass'], ['/stylist', '✦ Stylist', 'Chat mit KI'], ['/kalender', 'Kalender', 'Streaks & Erfolge'],
  ['/waesche', 'Wäsche', 'Sauber oder unterwegs'], ['/lookbook', 'Lookbook', 'Magazin, PDF, Abstimmung'], ['/kauf', 'Einkauf', 'Lücken, Wünsche, Verkauf'], ['/wissen', 'Wissen', 'Lexikon, Pflege, Quiz'], ['/saison', 'Saison', 'Ein- und auslagern'], ['/rueckblick', 'Rückblick', 'Monat & Jahr'], ['/scan', '◉ Auto-Scan', 'Teile freihändig scannen'],
]

export default function Profile() {
  const items = useItems()
  const trash = useLiveQuery(() => db.items.filter((i) => !!i.deletedAt).toArray(), [])
  const [name, setName] = useSetting('name', ''); const [theme, setTheme] = useSetting('theme', 'light'); const [fs, setFs] = useSetting('fontSize', 16)
  const [styles] = useSetting<string[]>('styles', []); const [last] = useSetting<number>('lastBackup', 0)
  const [key, setKey] = useSetting('apiKey', ''); const [consent, setConsent] = useSetting('aiConsent', false); const [model, setModel] = useSetting('aiModel', MODELS[0])
  const [cats, setCats] = useSetting<string[]>('categories', [...t.categories]); const [haptics, setHaptics] = useSetting('haptics', true); const [badges, setBadges] = useSetting('badges', true); const [bgHigh, setBgHigh] = useSetting('bgHigh', true)
  const doll = useLiveQuery(async () => (await db.settings.get('doll'))?.value as Blob | undefined, [])
  const [msg, setMsg] = useState<string>(); const [newCat, setNewCat] = useState(''); const file = useRef<HTMLInputElement>(null); const dollIn = useRef<HTMLInputElement>(null)

  const act = items ?? []
  const value = act.reduce((s, i) => s + (i.price ?? 0), 0)
  const priced = act.filter((i) => i.price && i.wornCount)
  const avg = priced.length ? priced.reduce((s, i) => s + i.price! / i.wornCount, 0) / priced.length : 0
  const top = [...act].sort((a, b) => b.wornCount - a.wornCount).slice(0, 3)
  const never = act.filter((i) => !i.wornCount)
  const count = (f: (i: (typeof act)[number]) => string | undefined) => Object.entries(act.reduce<Record<string, number>>((m, i) => { const k = f(i); return k ? { ...m, [k]: (m[k] ?? 0) + 1 } : m }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const brands = count((i) => i.brand); const favColors = count((i) => colorName(i.color))
  const spend = Object.entries(act.reduce<Record<string, number>>((m, i) => { const y = i.boughtAt?.slice(0, 4); return y && i.price ? { ...m, [y]: (m[y] ?? 0) + i.price } : m }, {})).sort()
  const forgotten = act.filter((i) => i.lastWorn && Date.now() - i.lastWorn > 90 * DAY).slice(0, 5)

  async function backup() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(await exportAll()); a.download = `wardrobe-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    await setSetting('lastBackup', Date.now()); toast('Sicherung gespeichert')
  }
  async function restore(f?: File) {
    if (!f || !confirm('Alle aktuellen Daten werden durch die Sicherung ersetzt. Fortfahren?')) return
    try { await importAll(f); toast('Wiederhergestellt') } catch (e) { setMsg('Fehler: ' + (e as Error).message) }
  }
  async function setDoll(f?: File) {
    if (!f) return; toast('Puppe wird freigestellt …')
    const small = await resize(f, 1100, 'image/png'); const r = await removeBg(small)
    await setSetting('doll', await resize(r.blob, 1000, 'image/png')); toast(r.ok ? 'Puppe gespeichert' : 'Gespeichert ohne Freistellen (Modell offline nicht verfügbar)')
  }

  return (
    <Page title={name ? `Hallo, ${name}` : 'Profil'} eyebrow="Deine Zentrale">
      {Date.now() - last > 30 * DAY && act.some((i) => !i.tags.includes('demo')) && <p className="rounded-2xl bg-accent/15 p-3 text-sm mb-5">Letzte Sicherung: {last ? new Date(last).toLocaleDateString('de') : 'noch nie'}. Sichere deine Daten weiter unten.</p>}
      {msg && <p role="alert" className="rounded-2xl bg-accent/15 p-3 text-sm mb-5">{msg}</p>}

      <ul className="grid grid-cols-2 gap-3 mb-9">{TOOLS.map(([to, n, d], k) => <li key={to} className={k === 0 ? 'col-span-2' : ''}><Link to={to} className="card p-4 block active:scale-[.97] transition h-full"><p className="display text-xl">{n}</p><p className="text-xs text-muted mt-1">{d}</p></Link></li>)}</ul>

      <Section title="Statistik">
        <div className="grid grid-cols-2 gap-3 mb-4"><Stat v={act.length} l="Teile" /><Stat v={`${value.toFixed(0)} €`} l="Gesamtwert" /><Stat v={avg ? `${avg.toFixed(2)} €` : '–'} l="⌀ pro Tragen" /><Stat v={never.length} l="nie getragen" /></div>
        <dl className="text-sm space-y-2">
          {!!top.length && <div><dt className="label !mb-0">Meistgetragen</dt><dd>{top.map((i) => `${i.name} (${i.wornCount}×)`).join(', ')}</dd></div>}
          {!!favColors.length && <div><dt className="label !mb-0">Lieblingsfarben</dt><dd className="flex gap-3 flex-wrap">{favColors.map(([n, c]) => <span key={n} className="inline-flex items-center gap-1.5"><Swatch hex={act.find((i) => colorName(i.color) === n)!.color} size={14} />{n} ({c})</span>)}</dd></div>}
          {!!brands.length && <div><dt className="label !mb-0">Lieblingsmarken</dt><dd>{brands.map(([b, n]) => `${b} (${n})`).join(', ')}</dd></div>}
          {!!spend.length && <div><dt className="label !mb-0">Ausgaben pro Jahr</dt><dd>{spend.map(([y, v]) => `${y}: ${v.toFixed(0)} €`).join(' · ')}</dd></div>}
          {!!forgotten.length && <div><dt className="label !mb-0">Vergessen (&gt; 90 Tage)</dt><dd>{forgotten.map((i) => i.name).join(', ')}. Kombiniere sie neu oder verkaufe sie.</dd></div>}
        </dl>
      </Section>

      <Section title="Darstellung">
        <Chips options={['Hell', 'Dunkel']} value={[theme === 'dark' ? 'Dunkel' : 'Hell']} onChange={(v) => v[0] && setTheme(v[0] === 'Dunkel' ? 'dark' : 'light')} />
        <label className="flex items-center gap-3 text-sm mt-3">Schrift<input type="range" min={14} max={22} value={fs} onChange={(e) => setFs(+e.target.value)} className="flex-1 accent-[var(--accent)]" /></label>
        <label className="block mt-3"><span className="label">Name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <p className="text-sm text-muted mt-2">Stile: {styles.join(', ') || '–'}</p>
        <label className="flex items-center gap-3 text-sm mt-3"><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={haptics} onChange={(e) => setHaptics(e.target.checked)} />Haptisches Feedback (Vibration)</label>
        <label className="flex items-center gap-3 text-sm mt-3"><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={bgHigh} onChange={(e) => setBgHigh(e.target.checked)} />Freistellen in hoher Qualität (einmalig ca. 170 MB Download)</label>
        <label className="flex items-center gap-3 text-sm mt-1 min-h-11"><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={badges} onChange={(e) => setBadges(e.target.checked)} />Erfolge und Streaks anzeigen</label>
      </Section>

      <Section title="Virtuelle Puppe">
        <p className="text-sm text-muted mb-3">Ein Ganzkörperfoto von dir (freigestellt) dient im Builder als Puppe, auf die du Teile legst. Bleibt auf dem Gerät und ist nicht in der Sicherung.</p>
        <div className="flex items-center gap-3">{doll && <Thumb blob={doll} alt="Deine Puppe" className="h-24 rounded-xl card checker" />}
          <button className="btn" onClick={() => dollIn.current?.click()}>{doll ? 'Ersetzen' : 'Foto wählen'}</button>{doll && <button className="btn" onClick={() => void db.settings.delete('doll')}>Entfernen</button>}</div>
        <input ref={dollIn} type="file" accept="image/*" hidden onChange={(e) => { void setDoll(e.target.files?.[0]); e.target.value = '' }} />
      </Section>

      <Section title="Kategorien">
        <div className="flex flex-wrap gap-2 mb-3">{cats.map((c) => <span key={c} className="chip">{c}{!(t.categories as readonly string[]).includes(c) && <button className="ml-2 min-h-0 px-1" aria-label={`${c} entfernen`} onClick={() => setCats(cats.filter((x) => x !== c))}>×</button>}</span>)}</div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = newCat.trim(); if (n && !cats.includes(n)) setCats([...cats, n]); setNewCat('') }}><input className="field flex-1" aria-label="Neue Kategorie" placeholder="Eigene Kategorie, z. B. Bademode" value={newCat} onChange={(e) => setNewCat(e.target.value)} /><button className="btn">Hinzufügen</button></form>
        <p className="text-xs text-muted mt-2">Eigene Kategorien zählen im Outfit-Builder als Accessoires.</p>
      </Section>

      <Section title="KI (optional)">
        <p className="text-sm text-muted mb-3">Mit eigenem Anthropic-API-Key: Foto-Analyse, Stylist, Kaufberatung, Verkaufstexte, Pflegefragen und mehr. Ohne Key läuft alles andere. Der Key bleibt nur auf diesem Gerät und ist nicht in der Sicherung.</p>
        <label><span className="label">API-Key</span><input className="field" type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value.trim())} /></label>
        <label className="flex items-start gap-3 text-sm mt-3"><input type="checkbox" className="size-5 mt-0.5 accent-[var(--accent)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>Ich verstehe: Bei KI-Funktionen werden Fotos (verkleinert) bzw. meine Schrankliste (nur Namen, Kategorien, Farben) an Anthropic gesendet. Sonst verlässt nichts das Gerät.</span></label>
        <div className="mt-3"><span className="label">Modell (Haiku: günstiger, Sonnet: klüger)</span><Chips options={MODELS} value={[model]} onChange={(v) => v[0] && setModel(v[0])} /></div>
        <p className="text-xs text-muted mt-2">Kosten: vor jeder Anfrage eine Token-Schätzung, danach der echte Verbrauch. Preise bei Anthropic.</p>
      </Section>

      <Section title={`Papierkorb (${trash?.length ?? 0}) · 30 Tage`}>
        {!trash?.length && <p className="text-sm text-muted">Leer.</p>}
        {trash?.map((i) => <div key={i.id} className="flex items-center gap-3"><Thumb blob={i.thumb} alt={i.name} className="size-12" /><span className="flex-1 text-sm truncate">{i.name}</span><button className="underline min-h-11 px-2 text-sm" onClick={() => db.items.update(i.id!, { deletedAt: undefined })}>Zurückholen</button></div>)}
      </Section>

      <Section title="Daten">
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={() => void backup()}>Sichern (JSON)</button>
          <button className="btn" onClick={() => file.current?.click()}>Wiederherstellen</button>
          <button className="btn col-span-2" onClick={async () => { await loadDemo(); toast('Demo-Schrank hinzugefügt') }}>Demo-Schrank hinzufügen</button>
          <button className="btn col-span-2 text-red-600" onClick={async () => { if (confirm('Wirklich ALLE Daten löschen? Das geht nicht rückgängig (außer du hast eine Sicherung).') && confirm('Letzte Rückfrage: alles löschen?')) { await wipeAll(); location.reload() } }}>Alle Daten löschen</button>
        </div>
        <input ref={file} type="file" accept="application/json" hidden onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = '' }} />
        <p className="text-xs text-muted mt-3">Alles bleibt auf diesem Gerät. Fotos werden nirgends hochgeladen, außer du nutzt bewusst KI-Funktionen.</p>
      </Section>
    </Page>
  )
}
