import { useAsync } from '../../hooks/useAsync'
import { fetchDataSources } from '../../services/dataSourceService'

export default function DataUpdateInfo() {
  const sources = useAsync(fetchDataSources, [])

  if (sources.loading) {
    return <span className="text-xs text-slate-500">Loading data info...</span>
  }

  if (sources.error) {
    return (
      <span className="text-xs text-red-600" title={sources.error}>
        Data info unavailable
      </span>
    )
  }

  const items = sources.data ?? []
  if (items.length === 0) {
    return <span className="text-xs text-slate-500">No data sources imported</span>
  }

  const years = [...new Set(items.map((source) => source.statistical_year))].sort().join(', ')
  const versions = [...new Set(items.map((source) => source.administrative_version))].join(', ')
  const updated = items.map((source) => source.collection_date).sort()[items.length - 1]
  const hasMock = items.some((source) => source.data_status === 'mock')

  return (
    <span className="text-xs text-slate-500">
      Statistics {years} · Administrative version {versions} · Updated {updated}
      {hasMock && <strong className="ml-2 text-amber-700">MOCK DATA</strong>}
    </span>
  )
}
