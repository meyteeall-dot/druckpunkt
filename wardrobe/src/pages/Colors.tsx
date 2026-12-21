import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { COLOR_QUIZ, t, UNDERTONES } from '../i18n/de'
import { db } from '../lib/db'
import { useItems, useSetting } from '../lib/hooks'
import { colorName, contrastRatio, harmonyScore, hexToHsl, hexToRgb, palette, simulateCvd, type CVD, type PaletteKind } from '../lib/color'
import { Chips, Page, Section, Swatch, Thumb } from '../components/ui'

const KINDS = Object.keys(t.palettes) as PaletteKind[]
const BASICS: [string, string][] = [['Schwarz', '#151515'], ['Weiß', '#f8f8f6'], ['Beige', '#d9c7a3'], ['Marineblau', '#101a3f'], ['Grau', '#808080'], ['Jeansblau', '#4a6a94']]
const copy = (s: string) => navigator.clipboard?.writeText(s)

export default function Colors() {
  const items = useItems()
  const saved = useLiveQuery(() => db.palettes.toArray(), [])
  const [base, setBase] = useState('#2b5fd0')
  const [pick, setPick] = useState<string>()
  const [fg, setFg] = useState('#1b1a17'), [bg, setBg] = useState('#f6f2ea')
  const [cvd, setCvd] = useState<string[]>([])
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [tone, setTone] = useSetting<string>('undertone', 'neutral')
  const [msg, setMsg] = useState<string>()

  const stats = useMemo(() => {
    const m = new Map<string, { n: number; hex: string }>()
    for (const i of items ?? []) { const k = colorName(i.color); m.set(k, { n: (m.get(k)?.n ?? 0) + 1, hex: i.color }) }
    return [...m].sort((a, b) => b[1].n - a[1].n)
  }, [items])
  const max = stats[0]?.[1].n ?? 1
  const missing = BASICS.filter(([n]) => !stats.some(([k]) => k === n))
  const matches = useMemo(() => pick ? (items ?? []).filter((i) => i.status === 'clean').map((i) => ({ i, ...harmonyScore([pick, i.color]) })).sort((a, b) => b.score - a.score) : [], [pick, items])
  const [h, s, l] = hexToHsl(base)
  const answered = Object.keys(answers).length === COLOR_QUIZ.length
  const sum = COLOR_QUIZ.reduce((n, q, qi) => n + (q.a[answers[qi]]?.[1] ?? 0), 0)
  const result = sum <= -2 ? 'kalt' : sum >= 2 ? 'warm' : 'neutral'
  const cr = contrastRatio(fg, bg)

  return (
    <Page title="Farben">
      <Section title="Farbkreis-Tool">
        <div className="flex items-center gap-3 mb-3">
          <input type="color" aria-label="Basisfarbe" value={base} onChange={(e) => setBase(e.target.value)} className="size-14 rounded-full border-0 p-0 bg-transparent" />
          <input className="field w-32" aria-label="HEX" value={base} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setBase(e.target.value.toLowerCase())} defaultValue={base} key={base} />
          <div className="text-xs"><p className="font-medium">{colorName(base)}</p><p className="text-muted">H{Math.round(h)} S{Math.round(s * 100)} L{Math.round(l * 100)}</p></div>
        </div>
        <div className="flex gap-2 mb-4 overflow-x-auto noscroll">
          {[['HEX', base], ['RGB', `rgb(${hexToRgb(base).join(', ')})`], ['HSL', `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`]].map(([k, v]) => <button key={k} className="chip" onClick={() => { copy(v); setMsg(`${k} kopiert: ${v}`) }}>{k} kopieren</button>)}
        </div>
        {msg && <p role="status" className="text-xs text-muted mb-2">{msg}</p>}
        {KINDS.map((k) => { const p = palette(base, k); return (
          <div key={k} className="mb-3"><div className="flex justify-between items-center"><p className="text-sm">{t.palettes[k]}</p>
            <button className="text-xs underline min-h-11 px-2" onClick={() => { const name = prompt('Name der Palette?', `${t.palettes[k]} ${colorName(base)}`); if (name) void db.palettes.add({ name, colors: p }) }}>Speichern</button></div>
            <div className="flex h-12 rounded-xl overflow-hidden border border-line">{p.map((c) => <button key={c} aria-label={`${colorName(c)} ${c} kopieren`} className="flex-1 min-h-0" style={{ background: c }} onClick={() => { copy(c); setMsg(`${c} kopiert`) }} />)}</div></div>) })}
        {!!saved?.length && <><p className="label mt-4">Meine Paletten</p>{saved.map((p) => <div key={p.id} className="flex items-center gap-3 mb-2"><div className="flex h-8 w-32 rounded-lg overflow-hidden border border-line">{p.colors.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}</div><span className="text-sm flex-1 truncate">{p.name}</span><button className="text-xs underline min-h-11 px-2" onClick={() => db.palettes.delete(p.id!)}>Löschen</button></div>)}</>}
      </Section>

      <Section title="Meine Farbpalette">
        {!stats.length ? <p className="text-sm text-muted">Noch keine Teile im Schrank.</p> : stats.map(([n, v]) => (
          <div key={n} className="flex items-center gap-2 mb-1.5 text-sm"><Swatch hex={v.hex} size={18} /><span className="w-28 truncate">{n}</span><div className="h-3 rounded-full bg-accent" style={{ width: `${(v.n / max) * 55}%` }} /><span className="text-muted text-xs">{v.n}</span></div>))}
        {!!missing.length && <p className="text-sm mt-3">Dir fehlen Basics für mehr Kombinationen: <b>{missing.map(([n]) => n).join(', ')}</b>.</p>}
      </Section>

      <Section title="Kombinier-Hilfe">
        <div className="flex flex-wrap gap-2 mb-3">{stats.map(([n, v]) => <button key={n} aria-label={n} aria-pressed={pick === v.hex} onClick={() => setPick(v.hex)} className={`rounded-full p-1 border-2 ${pick === v.hex ? 'border-fg' : 'border-transparent'}`}><Swatch hex={v.hex} size={34} /></button>)}</div>
        {pick && <>
          <p className="label">Passt dazu</p><ul className="flex gap-2 overflow-x-auto noscroll pb-2">{matches.filter((m) => m.score >= 85).slice(0, 8).map((m) => <li key={m.i.id} className="shrink-0 w-24 text-center"><Thumb blob={m.i.thumb} alt={m.i.name} className="w-24 aspect-square rounded-xl bg-card border border-line p-1" /><p className="text-[11px] mt-1 leading-tight">{m.notes[0]}</p></li>)}</ul>
          <p className="label mt-2">Passt eher nicht</p><ul className="flex gap-2 overflow-x-auto noscroll">{matches.filter((m) => m.score < 70).slice(-6).map((m) => <li key={m.i.id} className="shrink-0 w-24 text-center"><Thumb blob={m.i.thumb} alt={m.i.name} className="w-24 aspect-square rounded-xl bg-card border border-line p-1" /><p className="text-[11px] mt-1 leading-tight">{m.notes[0]}</p></li>)}</ul>
        </>}
      </Section>

      <Section title="Farbtyp-Check">
        {COLOR_QUIZ.map((q, qi) => <div key={q.q} className="mb-3"><p className="text-sm mb-1">{q.q}</p><div className="flex flex-wrap gap-2">{q.a.map(([a], ai) => <button key={a} className="chip" aria-pressed={answers[qi] === ai} onClick={() => setAnswers({ ...answers, [qi]: ai })}>{a}</button>)}</div></div>)}
        {answered && (() => { const u = UNDERTONES[result]; return (
          <div className="rounded-2xl bg-card border border-line p-4 pop"><p className="font-display text-xl">{u.title}</p><p className="text-sm text-muted mb-2">{u.note}</p>
            <div className="flex gap-2 mb-2">{u.good.map((c) => <Swatch key={c} hex={c} size={32} />)}</div><p className="text-xs text-muted mb-1">Eher meiden:</p><div className="flex gap-2 mb-3">{u.avoid.map((c) => <Swatch key={c} hex={c} size={26} />)}</div>
            <p className="text-xs text-muted mb-2">Eine Orientierung, kein Gesetz: Trag, was dir gefällt.</p>
            <button className="btn" onClick={() => setTone(result)}>{tone === result ? '✓ Im Profil gespeichert' : 'Im Profil speichern'}</button></div>) })()}
      </Section>

      <Section title={`Trendfarben ${t.trends.saison}`}><div className="flex gap-2">{t.trends.farben.map((c) => <div key={c} className="text-center"><Swatch hex={c} size={44} /><p className="text-[10px] text-muted mt-1">{colorName(c)}</p></div>)}</div></Section>

      <Section title="Farbpsychologie">
        <ul className="space-y-2">{t.psychology.map(([n, c, w, a]) => <li key={n} className="flex gap-3 items-start text-sm"><Swatch hex={c} size={28} /><div><b>{n}</b>: {w}<br /><span className="text-muted text-xs">Passt zu: {a}</span></div></li>)}</ul>
      </Section>

      <Section title="Kontrast-Prüfung">
        <div className="flex gap-3 mb-2"><label className="text-xs">Text<input type="color" className="block size-11" value={fg} onChange={(e) => setFg(e.target.value)} /></label><label className="text-xs">Grund<input type="color" className="block size-11" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
          <div className="flex-1 rounded-xl grid place-items-center text-lg font-medium border border-line" style={{ color: fg, background: bg }}>Beispiel Text</div></div>
        <p className="text-sm">Kontrast {cr.toFixed(1)}:1 · {cr >= 7 ? 'AAA' : cr >= 4.5 ? 'AA (gut lesbar)' : cr >= 3 ? 'nur für große Schrift' : 'zu schwach'}</p>
      </Section>

      <Section title="Farbenblind-Vorschau">
        <Chips options={['protanopie', 'deuteranopie', 'tritanopie']} value={cvd} onChange={setCvd} />
        <div className="flex h-12 rounded-xl overflow-hidden border border-line mt-3">{palette(base, 'tetradisch').map((c) => <span key={c} className="flex-1" style={{ background: cvd[0] ? simulateCvd(c, cvd[0] as CVD) : c }} />)}</div>
        <p className="text-xs text-muted mt-1">Die Palette oben, so gesehen bei {cvd[0] ?? 'normalem Sehen'}.</p>
      </Section>
    </Page>
  )
}
