import { useRef } from 'react'
import type { Item, Layer } from '../lib/db'
import { useBlobUrl } from '../lib/image'

function LayerImg({ item, l, selected, onDown, onMove }: { item: Item; l: Layer; selected?: boolean; onDown?: (e: React.PointerEvent) => void; onMove?: (e: React.PointerEvent) => void }) {
  const u = useBlobUrl(item.img)
  return u ? (
    <img src={u} alt={item.name} draggable={false} onPointerDown={onDown} onPointerMove={onMove}
      className={`absolute ${onDown ? 'cursor-grab' : 'pointer-events-none'} ${selected ? 'outline-2 outline-dashed outline-accent rounded-lg' : ''}`}
      style={{ left: `${l.x}%`, top: `${l.y}%`, width: `${l.s}%`, transform: `translate(-50%,-50%) rotate(${l.r}deg)`, touchAction: 'none' }} />
  ) : null
}

/** Quadratische Leinwand; mit onChange ist sie per Zeiger verschiebbar. */
export default function OutfitView({ layers, items, selected, onSelect, onChange, className = '' }: {
  layers: Layer[]; items: Map<number, Item>; selected?: number; onSelect?: (i: number) => void; onChange?: (l: Layer[]) => void; className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ i: number; dx: number; dy: number }>(null)
  const rel = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100] }
  return (
    <div ref={box} className={`relative aspect-square overflow-hidden rounded-3xl bg-card border border-line ${className}`} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
      {layers.map((l, i) => {
        const item = items.get(l.itemId); if (!item) return null
        return <LayerImg key={`${l.itemId}-${i}`} item={item} l={l} selected={selected === i}
          onDown={onChange ? (e) => { (e.target as Element).setPointerCapture(e.pointerId); const [px, py] = rel(e); drag.current = { i, dx: l.x - px, dy: l.y - py }; onSelect?.(i) } : undefined}
          onMove={onChange ? (e) => { const d = drag.current; if (!d || d.i !== i) return; const [px, py] = rel(e); onChange(layers.map((x, k) => (k === i ? { ...x, x: Math.max(0, Math.min(100, px + d.dx)), y: Math.max(0, Math.min(100, py + d.dy)) } : x))) } : undefined} />
      })}
    </div>
  )
}

/** Exportiert die Komposition als PNG (1:1 oder 9:16). */
export async function renderPng(layers: Layer[], items: Map<number, Item>, ratio: '1:1' | '9:16', dark: boolean, watermark: boolean): Promise<Blob> {
  const W = 1080, H = ratio === '1:1' ? 1080 : 1920
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d')!
  x.fillStyle = dark ? '#141412' : '#f6f2ea'; x.fillRect(0, 0, W, H)
  const side = W, oy = (H - W) / 2 // Quadrat mittig
  for (const l of layers) {
    const it = items.get(l.itemId); if (!it) continue
    const bmp = await createImageBitmap(it.img), w = (l.s / 100) * side
    x.save(); x.translate((l.x / 100) * side, oy + (l.y / 100) * side); x.rotate((l.r * Math.PI) / 180); x.drawImage(bmp, -w / 2, -w / 2, w, w); x.restore()
  }
  if (watermark) { x.fillStyle = dark ? '#f1ede4' : '#1b1a17'; x.font = '600 34px Georgia, serif'; x.textAlign = 'center'; x.fillText('WARDROBE', W / 2, H - 48) }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Export fehlgeschlagen'))), 'image/png'))
}
