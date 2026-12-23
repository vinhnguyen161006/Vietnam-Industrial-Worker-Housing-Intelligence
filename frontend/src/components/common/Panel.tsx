import type { ReactNode } from 'react'

interface PanelProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}

export default function Panel({ title, subtitle, actions, children, className = '' }: PanelProps) {
  return (
    <section aria-label={title} className={`flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink-900">{title}</h2>
          {subtitle && <p className="text-xs text-ink-500">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

export function ShareBar({ parts, ariaLabel }: { parts: { label: string; value: number; color: string; detail?: string }[]; ariaLabel: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={ariaLabel} className="flex h-2.5 overflow-hidden rounded-full bg-ink-100">
        {parts.map((part) => (
          <span key={part.label} style={{ width: `${total ? (part.value / total) * 100 : 0}%`, background: part.color }} />
        ))}
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-ink-700">
              <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: part.color }} />
              {part.label}
            </span>
            <span className="tabular-nums text-ink-900">
              {total ? `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format((part.value / total) * 100)}%` : '—'}
              {part.detail && <span className="ml-1 text-xs text-ink-500">· {part.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
