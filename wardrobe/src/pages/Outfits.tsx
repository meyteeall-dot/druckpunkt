import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { dayKey } from '../lib/streak'
import { useItems } from '../lib/hooks'
import OutfitView from '../components/OutfitView'
import { Empty, Page, Section } from '../components/ui'
import { useMemo } from 'react'

const iso = dayKey

export default function Outfits() {
  const outfits = useLiveQuery(() => db.outfits.orderBy('createdAt').reverse().toArray(), [])
  const cal = useLiveQuery(() => db.calendar.toArray(), [])
  const items = useItems()
  const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const week = Array.from({ length: 7 }, (_, k) => { const d = new Date(); d.setDate(d.getDate() + k); return d })
  const byDate = new Map((cal ?? []).map((c) => [c.date, c.outfitId]))
  const oMap = new Map((outfits ?? []).map((o) => [o.id!, o]))

  return (
    <Page title="Outfits" eyebrow={`${outfits?.length ?? 0} gespeichert`} action={<Link to="/outfit/neu" className="btn btn-primary">+ Neu</Link>}>
      <div className="grid grid-cols-2 gap-2 mb-7"><Link to="/planer" className="btn">Planer</Link><Link to="/stylist" className="btn">✦ Stylist</Link><Link to="/kalender" className="btn">Kalender</Link><Link to="/lookbook" className="btn">Lookbook</Link></div>
      <Section title="Diese Woche">
        <ul className="grid grid-cols-7 gap-1 text-center">
          {week.map((d) => { const o = oMap.get(byDate.get(iso(d)) ?? -1); return (
            <li key={iso(d)}>
              <label className="block"><span className="text-[10px] text-muted block">{d.toLocaleDateString('de', { weekday: 'short' })}</span>
                <span className={`block rounded-xl border min-h-16 text-xs grid place-items-center overflow-hidden bg-card ${o ? 'border-accent' : 'border-line'}`}>{o ? <span className="px-1 truncate w-full">{o.name}</span> : d.getDate()}</span>
                <select aria-label={`Outfit für ${d.toLocaleDateString('de')}`} className="w-full text-[10px] bg-transparent min-h-11" value={o?.id ?? ''} onChange={(e) => e.target.value ? db.calendar.put({ date: iso(d), outfitId: +e.target.value }) : db.calendar.delete(iso(d))}>
                  <option value="">–</option>{(outfits ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select></label>
            </li>) })}
        </ul>
      </Section>
      <Section title={`Gespeichert (${outfits?.length ?? 0})`}>
        {outfits && !outfits.length && <Empty cat="Kleid" text="Noch keine Outfits. Baue dein erstes im Builder."><Link to="/outfit/neu" className="btn btn-primary">Outfit bauen</Link></Empty>}
        <ul className="grid grid-cols-2 gap-3">
          {(outfits ?? []).map((o) => (
            <li key={o.id}><Link to={`/outfit/${o.id}`} className="block"><OutfitView layers={o.layers} items={map} /><p className="mt-2 text-sm font-medium truncate display">{o.fav && '★ '}{o.name}</p><p className="text-xs text-muted">{[o.occasion, o.season].filter(Boolean).join(' · ')}</p></Link></li>
          ))}
        </ul>
      </Section>
    </Page>
  )
}
