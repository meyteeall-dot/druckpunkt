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
    await Promise.all(list.map((i) => db.items.update(i.id!, { status })))
    toast(text, () => void Promise.all(prev.map(([id, s]) => db.items.update(id, { status: s }))))
  }
  const grid = (list: Item[], to: Status, text: (i: Item) => string) => (
    <ul className="grid grid-cols-4 gap-2">{list.map((i) => (
      <li key={i.id}><button className="card w-full p-1 active:scale-95 transition" aria-label={`${i.name}: ${text(i)}`} onClick={() => void set([i], to, text(i))}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square" /></button></li>))}</ul>)
  const laundry = by('laundry'), clean = by('clean')
  return (
    <Page title="Wäsche" eyebrow="Sauber & unterwegs" action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <div className="grid grid-cols-3 gap-2 mb-7"><Stat v={clean.length} l="sauber" /><Stat v={laundry.length} l="Wäsche" /><Stat v={by('repair').length + by('lent').length} l="unterwegs" /></div>
      <Section title={`In der Wäsche (${laundry.length})`}>
        {!laundry.length ? <p className="text-sm text-muted">Nichts in der Wäsche. Vorschläge nutzen nur saubere Teile.</p> : <>
          <p className="text-xs text-muted mb-3">Tippe ein Teil an, sobald es wieder sauber ist.</p>{grid(laundry, 'clean', (i) => `${i.name} ist wieder sauber`)}
          <button className="btn btn-primary w-full mt-4" onClick={() => void set(laundry, 'clean', 'Alles sauber')}>Alles ist sauber</button></>}
      </Section>
      {(['repair', 'lent'] as Status[]).map((s) => by(s).length ? <Section key={s} title={`${t.statuses[s]} (${by(s).length})`}>{grid(by(s), 'clean', (i) => `${i.name} ist zurück`)}</Section> : null)}
      <Section title={`Sauber (${clean.length})`}>
        {!clean.length ? <Empty text="Kein sauberes Teil im Schrank." /> : <>
          <p className="text-xs text-muted mb-3">Tippe ein Teil an, um es in die Wäsche zu legen.</p>{grid(clean, 'laundry', (i) => `${i.name} in die Wäsche gelegt`)}</>}
      </Section>
    </Page>
  )
}
