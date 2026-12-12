import { useHealth } from '../../hooks/useHealth'

export default function HealthStatus() {
  const { data, loading, error } = useHealth()

  if (loading) {
    return <p className="text-sm text-slate-500">Checking backend connection...</p>
  }

  if (error || !data) {
    return <p className="text-sm text-red-600">Backend unreachable: {error ?? 'no response'}</p>
  }

  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <div className="rounded-xl bg-slate-50 p-4">
        <dt className="text-xs uppercase tracking-wide text-slate-500">API status</dt>
        <dd className="mt-1 text-base font-semibold text-slate-900">{data.status}</dd>
      </div>
      <div className="rounded-xl bg-slate-50 p-4">
        <dt className="text-xs uppercase tracking-wide text-slate-500">Database</dt>
        <dd className="mt-1 text-base font-semibold text-slate-900">{data.database}</dd>
      </div>
      <div className="rounded-xl bg-slate-50 p-4">
        <dt className="text-xs uppercase tracking-wide text-slate-500">PostGIS</dt>
        <dd className="mt-1 text-base font-semibold text-slate-900">{data.postgis_version ?? 'not detected'}</dd>
      </div>
    </dl>
  )
}
