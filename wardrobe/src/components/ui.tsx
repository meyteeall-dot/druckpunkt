import type { ReactNode } from 'react'
import { useBlobUrl } from '../lib/image'

export function Thumb({ blob, alt, className = '' }: { blob?: Blob; alt: string; className?: string }) {
  const u = useBlobUrl(blob)
  return u ? <img src={u} alt={alt} draggable={false} loading="lazy" className={`object-contain ${className}`} /> : <div className={`animate-pulse bg-line/50 ${className}`} />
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
  <span role="img" aria-label={label ?? hex} title={hex} className="inline-block rounded-full border border-black/15 shrink-0" style={{ background: hex, width: size, height: size }} />
)
export const Page = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <main className="px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-28 max-w-2xl mx-auto pop">
    <header className="flex items-end justify-between mb-5"><h1 className="h1">{title}</h1>{action}</header>
    {children}
  </main>
)
export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-7"><h2 className="label">{title}</h2>{children}</section>
)
