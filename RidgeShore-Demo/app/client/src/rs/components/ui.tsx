import type { ReactNode } from 'react'

export function Panel({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-paper rounded-lg border border-line ${className}`}>
      {title && (
        <header className="flex items-baseline justify-between gap-4 px-5 pt-4 pb-3 border-b border-line">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  )
}

export function Delta({ value, unit = '%', goodWhenUp = true }: { value: number; unit?: string; goodWhenUp?: boolean }) {
  const good = value === 0 ? null : (value > 0) === goodWhenUp
  const cls = good === null ? 'text-slate' : good ? 'text-tide' : 'text-glow'
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±'
  return <span className={`text-sm font-medium ${cls}`}>{sign}{Math.abs(value).toFixed(1)}{unit}</span>
}

type PillTone = 'tide' | 'glow' | 'lichen' | 'slate'
const pillTones: Record<PillTone, string> = {
  tide: 'bg-tide-soft text-tide',
  glow: 'bg-glow-soft text-glow',
  lichen: 'bg-lichen-soft text-[#5f6a1d]',
  slate: 'bg-mist text-slate',
}
export function Pill({ tone = 'slate', children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${pillTones[tone]}`}>{children}</span>
}

export function Button({ variant = 'primary', children, onClick }: { variant?: 'primary' | 'quiet'; children: ReactNode; onClick?: () => void }) {
  const cls =
    variant === 'primary'
      ? 'bg-ink text-paper hover:bg-ink-2'
      : 'bg-transparent text-ink border border-line hover:bg-fog'
  return (
    <button type="button" onClick={onClick} className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${cls}`}>
      {children}
    </button>
  )
}

/** Small provenance chip: which governed asset a number comes from. */
export function Source({ children }: { children: ReactNode }) {
  return <span className="text-xs text-slate">Source: <span className="text-ink-2">{children}</span></span>
}

export function Stat({ label, value, delta, goodWhenUp, note }: { label: string; value: string; delta?: number; goodWhenUp?: boolean; note?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-slate">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight">{value}</span>
        {delta !== undefined && <Delta value={delta} goodWhenUp={goodWhenUp} />}
      </div>
      {note && <div className="text-xs text-slate mt-0.5">{note}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
      <div>
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-slate mt-1 max-w-[70ch]">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  )
}
