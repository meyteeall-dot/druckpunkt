import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CARE_SYMBOLS, CHALLENGES, LEXICON, PROPORTIONS, STAINS, STORAGE, STYLE_QUIZ } from '../i18n/content'
import { useAiReady, useSetting } from '../lib/hooks'
import { ask } from '../lib/ai'
import { dayKey } from '../lib/streak'
import { haptic, toast } from '../lib/toast'
import { Chips, Page, Section, Silhouette } from '../components/ui'

const TABS = ['Heute', 'Lexikon', 'Pflege', 'Proportionen']

function Symbol({ s }: { s: (typeof CARE_SYMBOLS)[number] }) {
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 40 40" className="size-12 shrink-0" role="img" aria-label={s.label}>
      {s.icon === 'tub' && <path d="M5 12h30l-4 20H9z" {...stroke} />}
      {s.icon === 'tri' && <path d="M20 6 36 34H4z" {...stroke} />}
      {s.icon === 'sq' && <><rect x="6" y="6" width="28" height="28" rx="2" {...stroke} /><circle cx="20" cy="20" r="9" {...stroke} /></>}
      {s.icon === 'iron' && <path d="M5 30h30l-3-12H18l-3-8H8z" {...stroke} />}
      {s.icon === 'circ' && <circle cx="20" cy="20" r="14" {...stroke} />}
      {s.num && <text x="20" y={s.icon === 'iron' ? 28 : 26} textAnchor="middle" fontSize="11" fill="currentColor" fontWeight="600">{s.num}</text>}
      {s.hand && <path d="M14 22c0-4 4-4 4-8m4 8c0-4 4-4 4-8" {...stroke} />}
      {s.cross && <path d="M4 4 36 36M36 4 4 36" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />}
    </svg>
  )
}

function Today() {
  const [done, setDone] = useSetting<string[]>('challengeDone', []); const [styles, setStyles] = useSetting<string[]>('styles', [])
  const dayNo = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5); const today = dayKey(new Date())
  const ch = CHALLENGES[dayNo % CHALLENGES.length]; const ok = done.includes(today)
  const [step, setStep] = useState(0); const [score, setScore] = useState<Record<string, number>>({})
  const top = Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const fin = step >= STYLE_QUIZ.length
  return (<>
    <section className="card p-5 mb-7 relative overflow-hidden"><div aria-hidden className="absolute -right-8 -top-8 size-32 rounded-full blur-3xl" style={{ background: 'var(--glow)' }} />
      <p className="label !text-accent">Stil-Challenge des Tages</p><p className="display text-2xl leading-snug mb-4">{ch}</p>
      <button className={`btn ${ok ? '' : 'btn-accent'}`} onClick={() => { haptic(20); setDone(ok ? done.filter((d) => d !== today) : [...done, today]); if (!ok) toast('Geschafft. Stark.') }}>{ok ? '✓ Erledigt' : 'Als erledigt markieren'}</button>
      <p className="text-xs text-muted mt-3">{done.length} Challenges insgesamt geschafft.</p></section>
    <Section title="Mini-Quiz: Was ist dein Stil?">
      {!fin ? <div key={step} className="pop"><p className="text-xs text-muted mb-1">Frage {step + 1} von {STYLE_QUIZ.length}</p><p className="display text-xl mb-3">{STYLE_QUIZ[step].q}</p>
        <div className="grid gap-2">{STYLE_QUIZ[step].a.map(([label, st]) => <button key={label} className="btn justify-start !rounded-2xl text-left h-auto py-3" onClick={() => { setScore((s) => st.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), s)); setStep(step + 1) }}>{label}</button>)}</div></div>
        : <div className="card p-5 pop"><p className="label">Dein Ergebnis</p><div className="space-y-2 mb-4">{top.map(([s, n], k) => <div key={s} className="flex items-center gap-3"><span className={`display ${k ? 'text-lg text-muted' : 'text-3xl'} w-36`}>{s}</span><div className="h-2.5 rounded-full bg-accent" style={{ width: `${(n / top[0][1]) * 50}%` }} /></div>)}</div>
          <div className="flex gap-2"><button className="btn btn-primary" onClick={() => { setStyles([...new Set([...styles, ...top.map(([s]) => s)])]); toast('Zu deinen Stilen im Profil hinzugefügt') }}>Im Profil speichern</button><button className="btn" onClick={() => { setStep(0); setScore({}) }}>Nochmal</button></div></div>}
    </Section></>)
}

function Lexicon() {
  const [q, setQ] = useState(''); const [g, setG] = useState<string[]>([])
  const groups = useMemo(() => [...new Set(LEXICON.map((x) => x.group))], [])
  const list = LEXICON.filter((x) => (!g[0] || x.group === g[0]) && (x.term + x.text).toLowerCase().includes(q.toLowerCase()))
  return (<>
    <input className="field mb-3" type="search" placeholder="Begriff suchen …" aria-label="Lexikon durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /><Chips options={groups} value={g} onChange={setG} /><div className="h-4" />
    <ul className="space-y-3">{list.map((x) => <li key={x.term} className="card p-4 flex gap-4 items-center"><Silhouette cat={x.shape} className="size-16 shrink-0 rounded-xl checker" /><div><p className="display text-xl leading-tight">{x.term} <span className="text-[10px] uppercase tracking-widest text-muted font-sans">{x.group}</span></p><p className="text-sm text-muted mt-1">{x.text}</p></div></li>)}</ul>
    {!list.length && <p className="text-sm text-muted text-center py-10">Dazu gibt es noch keinen Eintrag.</p>}
  </>)
}

function Care() {
  const ai = useAiReady(); const [q, setQ] = useState(''); const [a, setA] = useState<string>(); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<string>()
  async function go() {
    setBusy(true)
    try { setA((await ask('Du bist ein Experte für Textilpflege. Antworte auf Deutsch kurz und praktisch (max. 5 Sätze) und weise auf Risiken hin, z. B. erst an verdeckter Stelle testen.', [{ role: 'user', content: q }], 400)).text) }
    catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (<>
    {ai && <div className="card p-4 mb-7"><p className="label">Frag den Pflege-Assistenten</p><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void go() }}><input className="field flex-1" aria-label="Pflegefrage" placeholder="z. B. Wie wasche ich Merino?" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-primary" disabled={busy || !q.trim()}>{busy ? '…' : '✦'}</button></form>{a && <p className="text-sm mt-3 whitespace-pre-wrap pop">{a}</p>}</div>}
    <Section title="Waschsymbole"><ul className="grid grid-cols-1 gap-2">{CARE_SYMBOLS.map((s) => <li key={s.label} className="card p-3 flex items-center gap-3"><Symbol s={s} /><div><p className="text-sm font-medium">{s.label}</p><p className="text-xs text-muted">{s.meaning}</p></div></li>)}</ul></Section>
    <Section title="Flecken"><ul className="space-y-2">{STAINS.map(([n, t]) => <li key={n} className="card"><button className="w-full text-left px-4 py-3 flex justify-between items-center" aria-expanded={open === n} onClick={() => setOpen(open === n ? undefined : n)}><span className="font-medium text-sm">{n}</span><span aria-hidden>{open === n ? '–' : '+'}</span></button>{open === n && <p className="px-4 pb-4 text-sm text-muted pop">{t}</p>}</li>)}</ul></Section>
    <Section title="Lagerung"><ul className="space-y-2 text-sm list-disc pl-5">{STORAGE.map((s) => <li key={s}>{s}</li>)}</ul></Section>
  </>)
}

function Proportions() {
  return <ul className="space-y-3">{PROPORTIONS.map((p) => <li key={p.title} className="card p-4 flex gap-4 items-center">
    <div className="shrink-0 w-20 -space-y-6"><Silhouette cat="Oberteil" color={p.top} className="w-20" /><Silhouette cat="Hose" color={p.bottom} className="w-20" /></div>
    <div><p className="display text-xl leading-tight">{p.title}</p><p className="label !text-accent !mb-1 mt-1">{p.rule}</p><p className="text-sm text-muted">{p.tip}</p></div></li>)}</ul>
}

export default function Wissen() {
  const nav = useNavigate(); const [tab, setTab] = useState(['Heute'])
  return (
    <Page title="Wissen" eyebrow="Offline verfügbar" action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <Chips options={TABS} value={tab} onChange={(v) => v[0] && setTab(v)} /><div className="h-5" />
      {tab[0] === 'Heute' ? <Today /> : tab[0] === 'Lexikon' ? <Lexicon /> : tab[0] === 'Pflege' ? <Care /> : <Proportions />}
    </Page>
  )
}
