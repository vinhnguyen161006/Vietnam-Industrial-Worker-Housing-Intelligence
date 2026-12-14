interface KpiCardProps {
  label: string
  value: string
  detail?: string
}

export default function KpiCard({ label, value, detail }: KpiCardProps) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-1 rounded-xl border border-ink-100 bg-white px-4 py-3 shadow-card">
      <h2 className="truncate text-xs font-medium text-ink-500">{label}</h2>
      <p className="truncate text-2xl font-semibold tabular-nums text-ink-900">{value}</p>
      {detail && <p className="truncate text-xs text-ink-500">{detail}</p>}
    </section>
  )
}
