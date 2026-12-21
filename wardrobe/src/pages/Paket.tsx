import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Wish } from '../lib/db'
import { useCategories, useItems, useSetting } from '../lib/hooks'
import { wishMatch } from '../lib/shop'
import { resize } from '../lib/image'
import { toast } from '../lib/toast'
import { Chips, Empty, Page, Section, Swatch, Thumb } from '../components/ui'
import { Verdict } from './Kauf'

const STATES: [NonNullable<Wish['state']>, string][] = [['keep', 'Nehmen'], ['maybe', 'Vielleicht'], ['drop', 'Raus']]

/** Paket-Planer (z. B. Taobao-Sammelbestellung): Kandidaten sammeln, markieren, gegen den Schrank prüfen, als Bild zeigen. */
export default function Paket() {
  const nav = useNavigate(); const items = useItems(); const cats = useCategories(); const [budget] = useSetting('budget', '')
  const all = useLiveQuery(() => db.wishlist.toArray(), []); const [cur, setCur] = useState('Mein Paket')
  const [f, setF] = useState<{ name: string; brand: string; price: string; category: string[]; color: string; img?: Blob }>({ name: '', brand: '', price: '', category: ['Oberteil'], color: '#4a6a94' })
  const parcels = useMemo(() => [...new Set((all ?? []).map((w) => w.parcel).filter(Boolean) as string[])], [all])
  const list = (all ?? []).filter((w) => w.parcel === cur)
  const sum = list.filter((w) => w.state !== 'drop').reduce((s, w) => s + (w.price ?? 0), 0)
  const add = async () => {
    if (!f.name.trim()) return
    await db.wishlist.add({ name: f.name.trim(), brand: f.brand.trim() || undefined, price: f.price ? Number(f.price.replace(',', '.')) : undefined, category: f.category[0], color: f.color, img: f.img, priority: 2, parcel: cur.trim() || 'Mein Paket', state: 'maybe' })
    setF({ ...f, name: '', price: '', img: undefined }); toast('Im Paket')
  }
  async function share() {
    const keep = list.filter((w) => w.state !== 'drop'); const c = document.createElement('canvas'); const cols = 2, cell = 520, rows = Math.max(1, Math.ceil(keep.length / cols)); c.width = cols * cell + 80; c.height = rows * (cell + 40) + 220
    const x = c.getContext('2d')!; x.fillStyle = '#f5f0e6'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#1d1b17'; x.font = '600 64px Georgia, serif'; x.fillText(cur, 40, 100); x.font = '32px Georgia, serif'; x.fillText(`${keep.length} Teile · ${sum.toFixed(0)} €`, 40, 155)
    for (const [n, w] of keep.entries()) {
      const px = 40 + (n % cols) * cell, py = 200 + Math.floor(n / cols) * (cell + 40)
      if (w.img) x.drawImage(await createImageBitmap(w.img), px, py, cell - 20, cell - 90); else { x.fillStyle = w.color ?? '#ccc'; x.fillRect(px, py, cell - 20, cell - 90) }
      x.fillStyle = w.state === 'keep' ? '#d65a2c' : '#8a8478'; x.font = '600 30px Georgia, serif'; x.fillText(`${w.state === 'keep' ? '✓ ' : '? '}${w.name}`.slice(0, 30), px, py + cell - 50); x.font = '26px Georgia, serif'; x.fillText(`${w.brand ?? ''} ${w.price ? w.price + ' €' : ''}`, px, py + cell - 15)
    }
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png')); const file = new File([blob], 'paket.png', { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {}); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); toast('Bild gespeichert') }
  }
  return (
    <Page title="Paket" eyebrow="Sammelbestellung planen" action={<button className="btn" onClick={() => nav(-1)}>Zurück</button>}>
      <label className="text-sm block mb-2">Name des Pakets<input className="field mt-1" aria-label="Name des Pakets" value={cur} onChange={(e) => setCur(e.target.value)} /></label>
      {parcels.length > 0 && <div className="mb-4"><Chips options={parcels} value={[cur]} onChange={(v) => v[0] && setCur(v[0])} /></div>}
      <div className="card p-4 mb-6 space-y-3">
        <input className="field" aria-label="Name des Teils" placeholder="Teil, z. B. Cargohose" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="grid grid-cols-2 gap-2"><input className="field" aria-label="Marke" placeholder="Marke" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /><input className="field" aria-label="Preis" inputMode="decimal" placeholder="Preis €" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></div>
        <Chips options={cats} value={f.category} onChange={(v) => v[0] && setF({ ...f, category: v })} />
        <div className="flex items-center gap-3"><label className="text-xs">Farbe<input type="color" aria-label="Farbe wählen" className="block size-11" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
          <label className="btn flex-1 cursor-pointer">{f.img ? '✓ Foto' : 'Foto / Screenshot'}<input type="file" accept="image/*" hidden onChange={async (e) => { const x = e.target.files?.[0]; if (x) setF({ ...f, img: await resize(x, 500) }) }} /></label></div>
        <button className="btn btn-primary w-full" disabled={!f.name.trim()} onClick={() => void add()}>Ins Paket legen</button>
      </div>
      {!list.length ? <Empty cat="Tasche" text="Noch nichts in diesem Paket. Lege Teile aus dem Shop an und markiere sie mit Nehmen, Vielleicht oder Raus." /> : (
        <Section title={`${list.length} ${list.length === 1 ? "Teil" : "Teile"} · ${sum.toFixed(0)} € ohne „Raus“`}>
          <ul className="space-y-3">{list.map((w) => { const m = wishMatch({ color: w.color, category: w.category }, items ?? []); return (
            <li key={w.id} className={`card p-4 ${w.state === 'drop' ? 'opacity-50' : ''}`}>
              <div className="flex items-center gap-3">{w.img ? <Thumb blob={w.img} alt="" className="size-16 rounded-xl" /> : <Swatch hex={w.color ?? '#ccc'} size={44} />}
                <div className="flex-1 min-w-0"><p className="font-medium truncate">{w.name}</p><p className="text-xs text-muted">{[w.brand, w.price ? `${w.price} €` : ''].filter(Boolean).join(' · ')}</p></div>
                <button className="text-xs underline min-h-11 px-2" aria-label={`${w.name} entfernen`} onClick={() => { const copy = { ...w }; void db.wishlist.delete(w.id!); toast('Entfernt', () => void db.wishlist.add(copy)) }}>Löschen</button></div>
              <div className="mt-2"><Chips options={STATES.map((x) => x[1])} value={[STATES.find((x) => x[0] === (w.state ?? 'maybe'))![1]]} onChange={(v) => v[0] && void db.wishlist.update(w.id!, { state: STATES.find((x) => x[1] === v[0])![0] })} /></div>
              <Verdict w={w} items={items ?? []} budget={Number(String(budget).replace(',', '.')) || undefined} />
              {m.with.length > 0 && <ul className="flex gap-1.5 mt-2 overflow-x-auto noscroll">{m.with.slice(0, 6).map((i) => <li key={i.id}><Link to={`/item/${i.id}`} aria-label={`${i.name} öffnen`}><Thumb blob={i.thumb} alt={i.name} className="size-12 rounded-lg checker" /></Link></li>)}</ul>}
            </li>) })}</ul>
          <button className="btn btn-primary w-full mt-4" onClick={() => void share()}>Paket als Bild zeigen</button>
        </Section>)}
    </Page>
  )
}
