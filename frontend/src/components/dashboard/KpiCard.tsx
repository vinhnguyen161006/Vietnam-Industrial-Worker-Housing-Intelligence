import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface KpiCardProps {
  label: string
  value: string
  detail?: string
  to?: string
  icon?: ReactNode
}

export default function KpiCard({ label, value, detail, to, icon }: KpiCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="break-words text-xs font-medium text-ink-500">{label}</h2>
        {icon && <span aria-hidden="true" className="text-brand-600">{icon}</span>}
      </div>
      <p className="break-words text-xl font-semibold tabular-nums text-ink-900 xl:text-[1.375rem]">{value}</p>
      {detail && <p className="break-words text-xs text-ink-500">{detail}</p>}
    </>
  )
  const className = 'flex min-w-0 flex-col gap-1 rounded-xl border border-ink-100 bg-white px-4 py-3 shadow-card'
  if (to) {
    return (
      <Link to={to} aria-label={label} className={`${className} transition-colors hover:border-brand-500`}>
        {body}
      </Link>
    )
  }
  return (
    <section aria-label={label} className={className}>
      {body}
    </section>
  )
}
