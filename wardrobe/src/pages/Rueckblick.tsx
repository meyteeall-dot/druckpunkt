import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useCalendar, useItems, useSetting } from '../lib/hooks'
import { periodOf, review } from '../lib/review'
import { toast } from '../lib/toast'
import OutfitView from '../components/OutfitView'
import { Chips, Empty, Page, Swatch, Thumb } from '../components/ui'

export default function Rueckblick() {
  const nav = useNavigate(); const cal = useCalendar(); const items = useItems(); const outfits = useLiveQuery(() => db.outfits.toArray(), []); const [theme] = useSetting('theme', 'light')
  const [kind, setKind] = useState<string[]>(['Monat']); const [ref, setRef] = useState(() => new Date())
  const k = kind[0] === 'Jahr' ? 'year' : 'month'; const { from, to } = periodOf(k, ref)
  const r = useMemo(() => (cal && items && outfits ? review(cal, outfits, items, from, to) : undefined), [cal, items, outfits, from, to])
  const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const label = k === 'year' ? String(ref.getFullYear()) : ref.toLocaleDateString('de', { month: 'long', year: 'numeric' })
  const go = (n: number) => { const d = new Date(ref); if (k === 'year') d.setFullYear(d.getFullYear() + n); else d.setMonth(d.getMonth() + n, 1); setRef(d) }

  async function share() {
    if (!r) return; const dark = theme === 'dark'; const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!
    x.fillStyle = dark ? '#12110f' : '#f5f0e6'; x.fillRect(0, 0, W, H); const fg = dark ? '#f2ede2' : '#1d1b17'; x.fillStyle = fg; x.textAlign = 'left'
    x.font = '600 28px Georgia, serif'; x.fillStyle = '#d65a2c'; x.fillText('MEIN RÜCKBLICK', 80, 110); x.fillStyle = fg; x.font = '600 96px Georgia, serif'; x.fillText(label, 80, 210)
    x.font = '700 200px Georgia, serif'; x.fillText(String(r.days), 80, 470); x.font = '40px Georgia, serif'; x.fillText(`Tage mit Outfit · ${r.uniqueOutfits} verschiedene Looks`, 80, 535)
    x.font = '600 36px Georgia, serif'; x.fillText('Meine Lieblingsteile', 80, 650)
    for (const [n, t] of r.topItems.slice(0, 3).entries()) { const b = await createImageBitmap(t.item.img); x.drawImage(b, 80 + n * 310, 690, 280, 280); x.font = '28px Georgia, serif'; x.fillText(`${t.n}× ${t.item.name}`.slice(0, 20), 80 + n * 310, 1010) }
    x.font = '600 36px Georgia, serif'; x.fillText('Meine Farben', 80, 1120); r.topColors.forEach((col, n) => { x.fillStyle = col.hex; x.beginPath(); x.arc(110 + n * 90, 1190, 32, 0, 7); x.fill() })
    const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png')); const f = new File([blob], 'rueckblick.png', { type: 'image/png' })
    if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }).catch(() => {}); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); toast('Bild gespeichert') }
  }
  const Card = ({ n, title, children }: { n: string; title: string; children: React.ReactNode }) => (
    <section className="snap-center shrink-0 w-[86%] card p-6 min-h-[26rem] flex flex-col"><p className="label !text-accent">{n} · {title}</p>{children}</section>)

  return (
    <Page title="Rückblick" eyebrow={label} action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <Chips options={['Monat', 'Jahr']} value={kind} onChange={(v) => v[0] && setKind(v)} />
      <div className="flex items-center justify-between my-4"><button className="btn !px-4" aria-label="Zurück in der Zeit" onClick={() => go(-1)}>‹</button><h2 className="display text-xl">{label}</h2><button className="btn !px-4" aria-label="Weiter in der Zeit" onClick={() => go(1)}>›</button></div>
      {!r ? <div className="skeleton rounded-3xl h-80" /> : !r.days ? <Empty cat="Kleid" text="In diesem Zeitraum sind keine Outfits im Kalender eingetragen. Trage Looks im Kalender oder mit „Heute getragen“ ein." /> : (<>
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory noscroll -mx-4 px-4 pb-3">
          <Card n="01" title="Dein Zeitraum"><p className="display text-8xl leading-none mt-auto">{r.days}</p><p className="text-lg mt-2">Tage mit Outfit</p><p className="text-sm text-muted mt-1">{r.uniqueOutfits} verschiedene Looks{r.topOccasion ? ` · meist „${r.topOccasion}“` : ''}</p></Card>
          <Card n="02" title="Lieblingsteile"><ul className="space-y-3 mt-3">{r.topItems.slice(0, 4).map((t, k) => <li key={t.item.id} className="flex items-center gap-3"><span className="display text-2xl w-6 text-accent">{k + 1}</span><Thumb blob={t.item.thumb} alt={t.item.name} className="size-14 rounded-xl checker" /><div className="min-w-0"><p className="text-sm font-medium truncate">{t.item.name}</p><p className="text-xs text-muted">{t.n}× getragen</p></div></li>)}</ul></Card>
          <Card n="03" title="Deine Farben"><ul className="space-y-3 mt-3">{r.topColors.map((c) => <li key={c.name} className="flex items-center gap-3"><Swatch hex={c.hex} size={30} /><span className="text-sm w-24">{c.name}</span><div className="h-3 rounded-full bg-accent" style={{ width: `${(c.n / r.topColors[0].n) * 45}%` }} /></li>)}</ul></Card>
          {r.topOutfit && <Card n="04" title="Lieblings-Look"><div className="mt-3"><OutfitView layers={r.topOutfit.outfit.layers} items={map} /></div><p className="display text-xl mt-3">{r.topOutfit.outfit.name}</p><p className="text-xs text-muted">{r.topOutfit.n}× getragen</p></Card>}
          <Card n="05" title="Dranbleiben"><p className="display text-8xl leading-none mt-auto text-accent">{r.streak}</p><p className="text-lg mt-2">Tage in Folge (Bestwert)</p>{!!r.unused.length && <p className="text-sm text-muted mt-4">Noch nicht dabei: {r.unused.slice(0, 3).map((i) => i.name).join(', ')}.</p>}</Card>
        </div>
        <button className="btn btn-primary w-full mt-4" onClick={() => void share()}>Als Bild teilen</button>
      </>)}
    </Page>
  )
}
