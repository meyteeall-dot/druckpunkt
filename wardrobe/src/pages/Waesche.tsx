import { useNavigate } from 'react-router-dom'
import { db, type Item, type Status } from '../lib/db'
import { useItems } from '../lib/hooks'
import { haptic, toast } from '../lib/toast'
import { Empty, Page, Section, Stat, Thumb } from '../components/ui'
import { t } from '../i18n/de'

export default function Waesche() {
  const items = useItems(); const nav = useNavigate()
  const by = (s: Status) => (items ?? []).filter((i) => i.status === s)
  const set = async (list: Item[], status: Status, text: string) => {
    const prev = list.map((i) => [i.id!, i.status] as const); haptic(10)
    await Promise.all(list.map((i) => db.items.update(i.id!, { status, ...(status === 'clean' ? { lentTo: undefined, lentAt: undefined } : {}) })))
    toast(text, () => void Promise.all(prev.map(([id, s]) => db.items.update(id, { status: s }))))
  }
  const grid = (list: Item[], to: Status, text: (i: Item) => string) => (
    <ul className="grid grid-cols-4 gap-2">{list.map((i) => (
      <li key={i.id}><button className="card w-full p-1 active:scale-95 transition" aria-label={`${i.name}: ${text(i)}`} onClick={() => void set([i], to, text(i))}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square" /></button></li>))}</ul>)
  const laundry = by('laundry'), clean = by('clean')
  return (
    <Page title="Wäsche" eyebrow="Sauber, verliehen, defekt" action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <div className="grid grid-cols-3 gap-2 mb-7"><Stat v={clean.length} l="sauber" /><Stat v={laundry.length} l="Wäsche" /><Stat v={by('repair').length + by('lent').length + by('broken').length + by('lost').length} l="nicht da" /></div>
      <Section title={`In der Wäsche (${laundry.length})`}>
        {!laundry.length ? <p className="text-sm text-muted">Nichts in der Wäsche. Vorschläge nutzen nur saubere Teile.</p> : <>
          <p className="text-xs text-muted mb-3">Tippe ein Teil an, sobald es wieder sauber ist.</p>{grid(laundry, 'clean', (i) => `${i.name} ist wieder sauber`)}
          <button className="btn btn-primary w-full mt-4" onClick={() => void set(laundry, 'clean', 'Alles sauber')}>Alles ist sauber</button></>}
      </Section>
      {by('lent').length > 0 && <Section title={`Verliehen (${by('lent').length})`}><ul className="space-y-2">{by('lent').map((i) => { const days = i.lentAt ? Math.floor((Date.now() - i.lentAt) / 864e5) : undefined; return (
        <li key={i.id} className="card p-3 flex items-center gap-3"><Thumb blob={i.thumb} alt={i.name} className="size-14" />
          <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{i.name}</p><p className={`text-xs ${days !== undefined && days > 30 ? 'text-accent font-medium' : 'text-muted'}`}>{i.lentTo ? `an ${i.lentTo}` : 'verliehen'}{days !== undefined ? ` · seit ${days} Tagen${days > 30 ? ' (Zeit zu fragen)' : ''}` : ''}</p></div>
          <button className="btn !px-4" onClick={() => void set([i], 'clean', `${i.name} ist zurück`)}>Zurück</button></li>) })}</ul></Section>}
      {([['repair', 'ist repariert'], ['broken', 'ist repariert'], ['lost', 'ist wieder aufgetaucht']] as [Status, string][]).map(([s2, w]) => by(s2).length ? <Section key={s2} title={`${t.statuses[s2]} (${by(s2).length})`}>{grid(by(s2), 'clean', (i) => `${i.name} ${w}`)}<p className="text-xs text-muted mt-2">Tippe ein Teil an, wenn es wieder da ist. Kaputte und verlorene Teile bleiben im Bestand, tauchen aber in keinem Vorschlag auf.</p></Section> : null)}
      <Section title={`Sauber (${clean.length})`}>
        {!clean.length ? <Empty text="Kein sauberes Teil im Schrank." /> : <>
          <p className="text-xs text-muted mb-3">Tippe ein Teil an, um es in die Wäsche zu legen.</p>{grid(clean, 'laundry', (i) => `${i.name} in die Wäsche gelegt`)}</>}
      </Section>
    </Page>
  )
}
