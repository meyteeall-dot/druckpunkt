import { useEffect, useState, type ReactNode } from 'react'
import { useBlobUrl } from '../lib/image'
import { drawGarment } from '../lib/demo'
import { dismiss, useToasts } from '../lib/toast'

export function Thumb({ blob, alt, className = '' }: { blob?: Blob; alt: string; className?: string }) {
  const u = useBlobUrl(blob)
  return u ? <img src={u} alt={alt} draggable={false} loading="lazy" className={`object-contain ${className}`} /> : <div className={`skeleton ${className}`} />
}
/** Gezeichnete Silhouette einer Kategorie (Lexikon, leere Zustände). */
export function Silhouette({ cat, color = '#8a8272', className = '' }: { cat: string; color?: string; className?: string }) {
  const [b, setB] = useState<Blob>()
  useEffect(() => { void drawGarment(cat, color, 240).then(setB) }, [cat, color])
  return <Thumb blob={b} alt="" className={className} />
}
export function Chips({ options, value, onChange, multi = false }: { options: readonly string[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean }) {
  return (
    <div className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4 pb-1">
      {options.map((o) => (
        <button key={o} className="chip" aria-pressed={value.includes(o)}
          onClick={() => onChange(multi ? (value.includes(o) ? value.filter((v) => v !== o) : [...value, o]) : value[0] === o ? [] : [o])}>{o}</button>
      ))}
    </div>
  )
}
export const Swatch = ({ hex, size = 28, label }: { hex: string; size?: number; label?: string }) => (
  <span role="img" aria-label={label ?? hex} title={hex} className="inline-block rounded-full shrink-0 ring-1 ring-black/15 ring-offset-2 ring-offset-card" style={{ background: hex, width: size, height: size, boxShadow: 'inset 0 -3px 6px #0003, inset 0 2px 3px #fff4' }} />
)
export const Page = ({ title, eyebrow, action, children }: { title: string; eyebrow?: string; action?: ReactNode; children: ReactNode }) => (
  <main className="px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32 max-w-2xl mx-auto pop">
    <header className="flex items-end justify-between mb-6 gap-3">
      <div className="min-w-0">{eyebrow && <p className="label !mb-2 text-accent">{eyebrow}</p>}<h1 className="h1">{title}</h1></div>{action}
    </header>
    {children}
  </main>
)
export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-8"><h2 className="label rule mb-3">{title}</h2>{children}</section>
)
export const Empty = ({ cat = 'Oberteil', text, children }: { cat?: string; text: string; children?: ReactNode }) => (
  <div className="text-center py-14 text-muted"><Silhouette cat={cat} className="size-28 mx-auto opacity-40 mb-3" /><p className="text-sm max-w-xs mx-auto mb-4">{text}</p>{children}</div>
)
export const Stat = ({ v, l }: { v: ReactNode; l: string }) => (
  <div className="card p-4"><p className="display text-3xl leading-none">{v}</p><p className="text-[11px] uppercase tracking-widest text-muted mt-2">{l}</p></div>
)
export function Toasts() {
  const list = useToasts()
  return (
    <div className="fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 pointer-events-none" role="status" aria-live="polite">
      {list.map((m) => (
        <div key={m.id} className="toast pointer-events-auto flex items-center gap-3 rounded-full bg-fg text-bg pl-5 pr-2 py-1 text-sm shadow-xl">
          {m.text}{m.undo && <button className="rounded-full px-4 min-h-10 font-semibold text-accent" onClick={() => { m.undo!(); dismiss(m.id) }}>Rückgängig</button>}
        </div>
      ))}
    </div>
  )
}
