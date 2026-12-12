import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface KpiCardProps {
  label: string
  value: string
  detail?: ReactNode
  to?: string
}

export default function KpiCard({ label, value, detail, to }: KpiCardProps) {
  const body = (
    <>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      {detail && <p className="mt-1 text-sm text-slate-600">{detail}</p>}
    </>
  )

  if (to) {
    return (
      <Link
        to={to}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-accent-500"
      >
        {body}
      </Link>
    )
  }

  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">{body}</div>
}
