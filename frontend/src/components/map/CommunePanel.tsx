import { useMemo, useState } from 'react'

import { useAsync } from '../../hooks/useAsync'
import ProvinceBarChart, { type BarDatum } from '../charts/ProvinceBarChart'
import { fetchCommune, fetchCommunes, fetchQualityChecks } from '../../services/communeService'
import { formatArea, formatInteger } from '../../utils/format'
import CommuneComparison from './CommuneComparison'

interface CommunePanelProps {
  provinceCode: string
  communeCode: string | null
  onSelect: (code: string) => void
  onClose: () => void
}

export default function CommunePanel({ provinceCode, communeCode, onSelect, onClose }: CommunePanelProps) {
  const communes = useAsync(() => fetchCommunes(provinceCode), [provinceCode])
  const checks = useAsync(() => fetchQualityChecks(`province:${provinceCode}`), [provinceCode])
  const [query, setQuery] = useState('')

  const top = useMemo<BarDatum[]>(() => {
    return (communes.data?.items ?? [])
      .filter((item): item is typeof item & { population_density: number } => item.population_density !== null)
      .sort((a, b) => b.population_density - a.population_density)
      .slice(0, 10)
      .map((item) => ({ code: item.commune_code, name: item.commune_name, value: item.population_density }))
  }, [communes.data])

  const items = useMemo(() => {
    const all = communes.data?.items ?? []
    const term = query.trim().toLowerCase()
    const filtered = term
      ? all.filter((item) => item.commune_name.toLowerCase().includes(term) || item.commune_code.includes(term))
      : all
    return [...filtered].sort((a, b) => (b.population_density ?? -1) - (a.population_density ?? -1))
  }, [communes.data, query])

  return (
    <div className="flex flex-col gap-4 border-t border-ink-100 p-4">
      {communeCode && <CommuneProfile key={communeCode} code={communeCode} onClose={onClose} />}

      {top.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink-900">Top 10 communes by density</h3>
          <p className="text-xs text-ink-500">Only communes with a loaded population are ranked.</p>
          <ProvinceBarChart
            items={top}
            format={formatInteger}
            valueLabel="Density"
            highlightCode={communeCode}
            onSelect={onSelect}
            height={300}
          />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink-900">
          Communes and wards{communes.data ? ` (${communes.data.total})` : ''}
        </h3>
        <label className="flex flex-col gap-1 text-xs text-ink-600">
          Search communes
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search commune..."
            className="rounded-lg border border-ink-300 px-3 py-1.5 text-sm text-ink-900 focus:border-accent-500 focus:outline-none"
          />
        </label>
        {communes.loading && <p className="text-sm text-ink-500">Loading communes...</p>}
        {communes.error && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-danger-600">Could not load communes: {communes.error}</p>
            <button
              type="button"
              onClick={communes.reload}
              className="rounded-md bg-accent-600 px-3 py-1 text-xs font-medium text-white hover:bg-accent-500"
            >
              Retry
            </button>
          </div>
        )}
        {communes.data && items.length === 0 && <p className="text-sm text-ink-500">No communes match.</p>}
        <ol className="max-h-72 divide-y divide-ink-100 overflow-y-auto rounded-lg border border-ink-100">
          {items.map((item) => (
            <li key={item.commune_code}>
              <button
                type="button"
                onClick={() => onSelect(item.commune_code)}
                aria-current={item.commune_code === communeCode ? 'true' : undefined}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent-50"
              >
                <span className="min-w-0 truncate text-ink-800">{item.commune_name}</span>
                <span className="shrink-0 text-xs text-ink-500">
                  {item.population_status === 'loaded' ? formatInteger(item.population) : 'No data'}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      {communeCode && communes.data && (
        <CommuneComparison communeCode={communeCode} options={communes.data.items} />
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink-900">Data checks</h3>
        {checks.loading && <p className="text-sm text-ink-500">Loading checks...</p>}
        {checks.error && <p className="text-sm text-danger-600">Could not load checks: {checks.error}</p>}
        <ul className="flex flex-col gap-2">
          {(checks.data?.items ?? []).map((check) => (
            <li key={check.check_name} className="rounded-lg border border-ink-100 p-2 text-xs text-ink-700">
              <span className={`mr-2 font-semibold ${statusTone(check.status)}`}>{check.status.toUpperCase()}</span>
              <span className="font-medium">{check.check_name.replace(/_/g, ' ')}</span>
              <p className="mt-1 text-ink-500">{check.message}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function CommuneProfile({ code, onClose }: { code: string; onClose: () => void }) {
  const detail = useAsync(() => fetchCommune(code), [code])

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-accent-200 bg-accent-50 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-accent-700">Commune profile</p>
          <h3 className="truncate text-base font-semibold text-ink-900">{detail.data?.commune_name ?? code}</h3>
          {detail.data && <p className="text-xs text-ink-500">{detail.data.commune_name_en}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-lg border border-ink-300 bg-white px-3 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50"
        >
          Close commune
        </button>
      </div>
      {detail.loading && <p className="text-sm text-ink-500">Loading commune profile...</p>}
      {detail.error && <p className="text-sm text-danger-600">Could not load commune profile: {detail.error}</p>}
      {detail.data && (
        <>
          <dl className="grid grid-cols-2 gap-2">
            <Figure label="Population" value={detail.data.population === null ? 'No data' : formatInteger(detail.data.population)} />
            <Figure
              label="Density (persons/km²)"
              value={detail.data.population_density === null ? 'No data' : formatInteger(detail.data.population_density)}
            />
            <Figure label="Area (GIS)" value={formatArea(detail.data.gis_area_km2)} />
            <Figure label="Unit type" value={unitLabel(detail.data.unit_type)} />
            <Figure label="Confidence level" value={detail.data.confidence_level ?? '—'} />
            <Figure label="Commune code" value={detail.data.commune_code} />
          </dl>
          <p className="text-xs text-ink-600">
            Population source: {detail.data.population_source?.source_name ?? 'none loaded'} (licence{' '}
            {detail.data.population_source?.license ?? '—'}, confidence {detail.data.confidence_level ?? '—'}). Boundaries:{' '}
            {detail.data.geometry_source.source_name} (MIT).
          </p>
          <p className="text-xs text-ink-500">Area is the GIS area of the boundary, not a statistical area.</p>
        </>
      )}
    </div>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white p-2">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold text-ink-900">{value}</dd>
    </div>
  )
}

function unitLabel(unitType: 'commune' | 'ward' | 'special_zone'): string {
  if (unitType === 'ward') return 'Ward'
  if (unitType === 'special_zone') return 'Special zone'
  return 'Commune'
}

function statusTone(status: 'pass' | 'warn' | 'fail'): string {
  if (status === 'pass') return 'text-accent-700'
  if (status === 'warn') return 'text-warning-700'
  return 'text-danger-600'
}
