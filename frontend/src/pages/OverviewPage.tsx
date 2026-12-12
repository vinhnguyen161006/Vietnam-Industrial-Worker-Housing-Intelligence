import HealthStatus from '../components/common/HealthStatus'

export default function OverviewPage() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">System status</h2>
      <p className="mb-4 mt-1 text-sm text-slate-600">
        Connection between the frontend, the API, and the database.
      </p>
      <HealthStatus />
    </section>
  )
}
