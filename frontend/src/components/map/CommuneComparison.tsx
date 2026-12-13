import { useState } from 'react'

import { useAsync } from '../../hooks/useAsync'
import { fetchCommune } from '../../services/communeService'
import type { CommuneDetail, CommuneSummary } from '../../types/commune'
import { formatArea, formatInteger } from '../../utils/format'

interface CommuneComparisonProps {
  communeCode: string
  options: CommuneSummary[]
}

export default function CommuneComparison({ communeCode, options }: CommuneComparisonProps) {
  const candidates = options.filter((item) => item.commune_code !== communeCode)
  const [otherCode, setOtherCode] = useState<string>('')
  const first = useAsync(() => fetchCommune(communeCode), [communeCode])
  const second = useAsync<CommuneDetail | null>(
    () => (otherCode ? fetchCommune(otherCode) : Promise.resolve(null)),
    [otherCode],
  )

  return (
    <section className="flex flex-col gap-2" aria-label="Compare two communes">
      <h3 className="text-sm font-semibold text-ink-900">Compare with another commune</h3>
      <label className="flex flex-col gap-1 text-xs text-ink-600">
        Second commune
        <select
          value={otherCode}
          onChange={(event) => setOtherCode(event.target.value)}
          className="rounded-lg border border-ink-300 bg-white px-3 py-1.5 text-sm text-ink-900 focus:border-accent-500 focus:outline-none"
        >
          <option value="">Select a commune</option>
          {candidates.map((item) => (
            <option key={item.commune_code} value={item.commune_code}>
              {item.commune_name}
            </option>
          ))}
        </select>
      </label>
      {second.data && first.data && (
        <table className="w-full table-fixed border-collapse text-xs">
          <thead>
            <tr className="text-left text-ink-500">
              <th scope="col" className="w-2/5 py-1 font-medium">Measure</th>
              <th scope="col" className="py-1 font-medium">{first.data.commune_name}</th>
              <th scope="col" className="py-1 font-medium">{second.data.commune_name}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            <CompareRow label="Population" a={formatCount(first.data.population)} b={formatCount(second.data.population)} />
            <CompareRow
              label="Density (persons/km²)"
              a={formatCount(first.data.population_density)}
              b={formatCount(second.data.population_density)}
            />
            <CompareRow label="Area (GIS)" a={formatArea(first.data.gis_area_km2)} b={formatArea(second.data.gis_area_km2)} />
            <CompareRow label="Unit type" a={first.data.unit_type} b={second.data.unit_type} />
            <CompareRow label="Confidence" a={first.data.confidence_level ?? '—'} b={second.data.confidence_level ?? '—'} />
          </tbody>
        </table>
      )}
      {second.loading && <p className="text-xs text-ink-500">Loading comparison...</p>}
      {second.error && <p className="text-xs text-danger-600">Could not load comparison: {second.error}</p>}
    </section>
  )
}

function CompareRow({ label, a, b }: { label: string; a: string; b: string }) {
  return (
    <tr>
      <th scope="row" className="py-1.5 pr-2 text-left font-medium text-ink-700">{label}</th>
      <td className="py-1.5 text-ink-900">{a}</td>
      <td className="py-1.5 text-ink-900">{b}</td>
    </tr>
  )
}

function formatCount(value: number | null): string {
  return value === null ? 'No data' : formatInteger(value)
}
