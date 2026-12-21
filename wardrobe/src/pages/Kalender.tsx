import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useCalendar, useItems, useSetting } from '../lib/hooks'
import { BADGES, bestStreak, dayKey, streak } from '../lib/streak'
import { Page, Section, Stat } from '../components/ui'
import OutfitView from '../components/OutfitView'

export default function Kalender() {
  const nav = useNavigate(); const cal = useCalendar(); const items = useItems()
  const outfits = useLiveQuery(() => db.outfits.toArray(), []); const [showBadges] = useSetting('badges', true)
  const [m, setM] = useState(() => { const d = new Date(); d.setDate(1); return d }); const [sel, setSel] = useState<string>()
  const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const oMap = new Map((outfits ?? []).map((o) => [o.id!, o])); const byDate = new Map((cal ?? []).map((c) => [c.date, c.outfitId]))
  const dates = (cal ?? []).map((c) => c.date); const cur = streak(dates), best = bestStreak(dates)
  const first = (m.getDay() + 6) % 7; const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, k) => new Date(m.getFullYear(), m.getMonth(), k + 1))]
  const today = dayKey(new Date())
  const state = { items: items?.length ?? 0, outfits: outfits?.length ?? 0, streak: cur, bestStreak: best, wears: (items ?? []).reduce((s, i) => s + i.wornCount, 0) }
  const go = (n: number) => { const d = new Date(m); d.setMonth(d.getMonth() + n); setM(d); setSel(undefined) }
  return (
    <Page title="Kalender" eyebrow={`${cur} Tage Streak`} action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <div className="grid grid-cols-3 gap-2 mb-6"><Stat v={cur} l="aktuell" /><Stat v={best} l="Rekord" /><Stat v={dates.length} l="Tage geplant" /></div>
      <div className="flex items-center justify-between mb-3">
        <button className="btn !px-4" aria-label="Voriger Monat" onClick={() => go(-1)}>‹</button>
        <h2 className="display text-xl">{m.toLocaleDateString('de', { month: 'long', year: 'numeric' })}</h2>
        <button className="btn !px-4" aria-label="Nächster Monat" onClick={() => go(1)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-widest text-muted mb-1">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1 mb-4">
        {cells.map((d, k) => { if (!d) return <span key={k} />; const key = dayKey(d); const o = oMap.get(byDate.get(key) ?? -1); return (
          <button key={k} aria-label={`${d.getDate()}. ${o ? o.name : 'kein Outfit'}`} aria-pressed={sel === key} onClick={() => setSel(sel === key ? undefined : key)}
            className={`relative aspect-square rounded-xl border text-xs overflow-hidden min-h-0 transition ${sel === key ? 'border-accent ring-2 ring-accent' : key === today ? 'border-fg' : 'border-line'} ${o ? 'bg-card' : ''}`}>
            {o && <div className="absolute inset-0 opacity-90"><OutfitView layers={o.layers} items={map} className="!rounded-none !border-0 !bg-transparent" /></div>}
            <span className={`absolute top-0.5 left-1 text-[10px] ${o ? 'font-semibold' : 'text-muted'}`}>{d.getDate()}</span>
          </button>) })}
      </div>
      {sel && <div className="card p-4 pop mb-6">
        <p className="label">{new Date(sel + 'T12:00').toLocaleDateString('de', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <select className="field" aria-label="Outfit für diesen Tag" value={byDate.get(sel) ?? ''} onChange={(e) => void (e.target.value ? db.calendar.put({ date: sel, outfitId: +e.target.value }) : db.calendar.delete(sel))}>
          <option value="">Kein Outfit</option>{(outfits ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        {!outfits?.length && <p className="text-xs text-muted mt-2">Lege zuerst ein Outfit im Builder an.</p>}
      </div>}
      {showBadges && <Section title="Erfolge">
        <ul className="grid grid-cols-2 gap-2">{BADGES.map((b) => { const ok = b.ok(state); return (
          <li key={b.id} className={`card p-3 flex items-center gap-3 ${ok ? '' : 'opacity-45'}`}><span className={`size-9 rounded-full grid place-items-center text-sm ${ok ? 'bg-accent text-white' : 'bg-line'}`} aria-hidden>{ok ? '★' : '·'}</span>
            <div><p className="text-sm font-medium leading-tight">{b.name}</p><p className="text-[11px] text-muted">{b.hint}</p></div></li>) })}</ul>
      </Section>}
    </Page>
  )
}
