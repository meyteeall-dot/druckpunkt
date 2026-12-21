import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Outfit } from '../lib/db'
import { useItems, useSetting } from '../lib/hooks'
import { colorName } from '../lib/color'
import { outfitScore } from '../lib/outfit'
import { toast } from '../lib/toast'
import OutfitView, { renderPng } from '../components/OutfitView'
import { Chips, Empty, Page, Section, Swatch } from '../components/ui'

export default function Lookbook() {
  const nav = useNavigate(); const items = useItems(); const outfits = useLiveQuery(() => db.outfits.toArray(), [])
  const [theme] = useSetting('theme', 'light'); const [onlyFav, setOnlyFav] = useState<string[]>([])
  const [slide, setSlide] = useState<number>(); const [ab, setAb] = useState<number[]>([])
  const map = useMemo(() => new Map((items ?? []).map((i) => [i.id!, i])), [items])
  const list = useMemo(() => [...(outfits ?? [])].filter((o) => !onlyFav[0] || o.fav).sort((a, b) => Number(b.fav) - Number(a.fav) || b.createdAt - a.createdAt), [outfits, onlyFav])

  useEffect(() => { // Slideshow: Autoplay + Tastatur
    if (slide === undefined) return
    const t = setInterval(() => setSlide((s) => (s === undefined ? s : (s + 1) % list.length)), 4000)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setSlide(undefined); if (e.key === 'ArrowRight') setSlide((s) => ((s ?? 0) + 1) % list.length); if (e.key === 'ArrowLeft') setSlide((s) => ((s ?? 0) - 1 + list.length) % list.length) }
    window.addEventListener('keydown', k); return () => { clearInterval(t); window.removeEventListener('keydown', k) }
  }, [slide === undefined, list.length]) // eslint-disable-line react-hooks/exhaustive-deps

  async function poll() {
    const [a, b] = ab.map((id) => outfits!.find((o) => o.id === id)!)
    const W = 1080, H = 1500, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!
    x.fillStyle = theme === 'dark' ? '#12110f' : '#f5f0e6'; x.fillRect(0, 0, W, H)
    const dark = theme === 'dark'; x.fillStyle = dark ? '#f2ede2' : '#1d1b17'; x.textAlign = 'center'
    x.font = '600 64px Georgia, serif'; x.fillText('Welches Outfit?', W / 2, 110)
    for (const [k, o] of [a, b].entries()) {
      const bmp = await createImageBitmap(await renderPng(o.layers, map, '1:1', dark, false)); const px = 40 + k * 520
      x.drawImage(bmp, px, 190, 480, 480); x.font = '700 120px Georgia, serif'; x.fillStyle = '#d65a2c'; x.fillText(k ? 'B' : 'A', px + 240, 830); x.fillStyle = dark ? '#f2ede2' : '#1d1b17'; x.font = '36px Georgia, serif'; x.fillText(o.name.slice(0, 22), px + 240, 890)
    }
    x.font = '34px Georgia, serif'; x.fillStyle = '#8a8272'; x.fillText('Stimm ab: A oder B?', W / 2, H - 80)
    const blob = await new Promise<Blob>((r) => c.toBlob((bb) => r(bb!), 'image/png'))
    const file = new File([blob], 'abstimmung.png', { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {})
    else { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = file.name; l.click(); toast('Bild gespeichert') }
  }

  const palette = (o: Outfit) => [...new Set(o.layers.map((l) => map.get(l.itemId)?.color).filter((c): c is string => !!c))]
  const cur = slide !== undefined ? list[slide] : undefined
  return (
    <Page title="Lookbook" eyebrow="Deine besten Looks" action={<button className="btn no-print" onClick={() => nav(-1)}>Zurück</button>}>
      {!list.length && <Empty cat="Kleid" text={outfits?.length ? 'Keine Favoriten markiert.' : 'Noch keine Outfits. Baue welche im Builder, sie erscheinen hier als Magazin.'} />}
      {!!outfits?.length && <div className="flex gap-2 mb-6 no-print"><Chips options={['Nur Favoriten']} value={onlyFav} onChange={setOnlyFav} />
        <button className="chip" disabled={!list.length} onClick={() => setSlide(0)}>▶ Slideshow</button><button className="chip" disabled={!list.length} onClick={() => window.print()}>PDF / Drucken</button></div>}
      <div className="space-y-10">{list.map((o, k) => { const sc = outfitScore(o.layers, map).score; return (
        <article key={o.id} className="print-page pop" style={{ animationDelay: `${Math.min(k, 6) * 60}ms` }}>
          <p className="label !text-accent">{String(k + 1).padStart(2, '0')} · {[o.occasion, o.season, o.mood].filter(Boolean).join(' · ') || 'Look'}</p>
          <h2 className="display text-3xl mb-3">{o.fav && '★ '}{o.name}</h2>
          <OutfitView layers={o.layers} items={map} />
          <div className="flex items-center gap-2 mt-3">{palette(o).map((c) => <Swatch key={c} hex={c} size={22} label={colorName(c)} />)}{sc > 0 && <span className="ml-auto text-xs text-muted">Farbscore {sc}</span>}</div>
          <p className="text-sm mt-2">{o.layers.map((l) => map.get(l.itemId)?.name).filter(Boolean).join(' · ')}</p>
          {o.notes && <p className="text-sm text-muted italic mt-1">„{o.notes}“</p>}
        </article>) })}</div>

      {(outfits?.length ?? 0) >= 2 && <div className="no-print mt-10"><Section title="Welches Outfit soll ich nehmen?">
        <p className="text-sm text-muted mb-3">Wähle zwei Outfits. Daraus entsteht ein Bild zum Teilen, bei dem deine Freunde abstimmen.</p>
        <div className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4 mb-3">{outfits!.map((o) => <button key={o.id} aria-pressed={ab.includes(o.id!)} aria-label={o.name} onClick={() => setAb((s) => s.includes(o.id!) ? s.filter((x) => x !== o.id) : [...s.slice(-1), o.id!])} className={`shrink-0 w-24 card p-1 ${ab.includes(o.id!) ? 'ring-2 ring-accent' : ''}`}><OutfitView layers={o.layers} items={map} className="!rounded-xl" /><span className="text-[10px] block truncate mt-1">{o.name}</span></button>)}</div>
        <button className="btn btn-primary w-full" disabled={ab.length !== 2} onClick={() => void poll()}>Abstimmungsbild erstellen</button></Section></div>}

      {cur && (
        <div className="fixed inset-0 z-[60] bg-bg flex flex-col items-center justify-center p-6 no-print" role="dialog" aria-label="Slideshow" onClick={() => setSlide(((slide ?? 0) + 1) % list.length)}>
          <button className="btn absolute top-[max(1rem,env(safe-area-inset-top))] right-4" onClick={(e) => { e.stopPropagation(); setSlide(undefined) }}>Schließen</button>
          <div key={cur.id} className="w-full max-w-md pop"><p className="label text-center !text-accent">{(slide ?? 0) + 1} / {list.length}</p><h2 className="display text-4xl text-center mb-4">{cur.name}</h2><OutfitView layers={cur.layers} items={map} /></div>
        </div>)}
    </Page>
  )
}
