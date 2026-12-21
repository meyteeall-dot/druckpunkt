import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, setSetting, type Item } from '../lib/db'
import { useItems } from '../lib/hooks'
import { dusty, nextSeason, rotation, seasonKey, seasonOf, STORED } from '../lib/season'
import { haptic, toast } from '../lib/toast'
import { Empty, Page, Section, Stat, Thumb } from '../components/ui'

export default function Saison() {
  const nav = useNavigate(); const items = useItems(); const season = seasonOf(); const next = nextSeason(season)
  useEffect(() => { void setSetting('seasonSeen', seasonKey()) }, []) // Erinnerung gilt damit als gesehen
  if (!items) return <Page title="Saison"><div className="skeleton rounded-3xl h-40" /></Page>
  const r = rotation(items, season); const dust = dusty(items, season); const stored = items.filter((i) => i.tags.includes(STORED))
  const tag = async (list: Item[], on: boolean, text: string) => {
    const before = list.map((i) => [i.id!, i.tags] as const); haptic(12)
    await Promise.all(list.map((i) => db.items.update(i.id!, { tags: on ? [...new Set([...i.tags, STORED])] : i.tags.filter((x) => x !== STORED) })))
    toast(text, () => void Promise.all(before.map(([id, tags]) => db.items.update(id, { tags }))))
  }
  const grid = (list: Item[], on: boolean) => <ul className="grid grid-cols-4 gap-2">{list.map((i) => <li key={i.id}><button className="card w-full p-1 active:scale-95 transition" aria-label={`${i.name} ${on ? 'einlagern' : 'rausholen'}`} onClick={() => void tag([i], on, on ? `${i.name} eingelagert` : `${i.name} rausgeholt`)}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square" /></button></li>)}</ul>
  return (
    <Page title={season} eyebrow="Saison-Rotation" action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <div className="grid grid-cols-3 gap-2 mb-7"><Stat v={r.pack.length} l="einlagern" /><Stat v={r.unpack.length} l="rausholen" /><Stat v={stored.length} l="eingelagert" /></div>
      {!r.pack.length && !r.unpack.length && !dust.length && <Empty cat="Jacke" text={`Alles bereit für den ${season}. Es gibt nichts umzuräumen.`} />}
      {!!r.pack.length && <Section title={`Jetzt einlagern (${r.pack.length})`}>
        <p className="text-xs text-muted mb-3">Diese Teile passen nicht zum {season}. Eingelagerte Teile tauchen in keinen Vorschlägen mehr auf, bleiben aber im Bestand.</p>{grid(r.pack, true)}
        <button className="btn btn-primary w-full mt-4" onClick={() => void tag(r.pack, true, `${r.pack.length} Teile eingelagert`)}>Alle einlagern</button></Section>}
      {!!r.unpack.length && <Section title={`Rausholen (${r.unpack.length})`}>{grid(r.unpack, false)}
        <button className="btn btn-primary w-full mt-4" onClick={() => void tag(r.unpack, false, `${r.unpack.length} Teile rausgeholt`)}>Alle rausholen</button></Section>}
      {!!dust.length && <Section title={`Seit Monaten ungetragen (${dust.length})`}>
        <p className="text-xs text-muted mb-3">Passt zum {season}, wurde aber seit über 120 Tagen nicht getragen. Neu kombinieren oder verkaufen?</p>
        <ul className="grid grid-cols-4 gap-2">{dust.slice(0, 8).map((i) => <li key={i.id}><button className="card w-full p-1" aria-label={`${i.name} öffnen`} onClick={() => nav(`/item/${i.id}`)}><Thumb blob={i.thumb} alt={i.name} className="w-full aspect-square" /></button></li>)}</ul></Section>}
      <p className="text-xs text-muted">Danach: {next}. Zum Wechsel gibt es hier eine Erinnerung im Schrank.</p>
    </Page>
  )
}
