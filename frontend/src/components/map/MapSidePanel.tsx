import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { useAsync } from '../../hooks/useAsync'
import { fetchProvince } from '../../services/provinceService'
import type { ProvinceFeatureProperties } from '../../types/province'
import { formatArea, formatInteger } from '../../utils/format'
import { classIndex } from '../../utils/classify'
import { CHOROPLETH_COLORS } from './choropleth'
import CommunePanel from './CommunePanel'

interface MapSidePanelProps {
  properties: ProvinceFeatureProperties[]
  layer: 'boundaries' | 'density'
  breaks: number[]
  selectedCode: string | null
  selectedCommune: string | null
  onSelect: (code: string) => void
  onClear: () => void
  onSelectCommune: (code: string) => void
  onClearCommune: () => void
}

export default function MapSidePanel({
  properties,
  layer,
  breaks,
  selectedCode,
  selectedCommune,
  onSelect,
  onClear,
  onSelectCommune,
  onClearCommune,
}: MapSidePanelProps) {
  return (
    <aside
      aria-label="Province panel"
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card lg:h-[calc(100vh-15rem)]"
    >
      {selectedCode ? (
        <ProvinceProfile key={selectedCode} code={selectedCode} onClose={onClear}>
          <CommunePanel
            provinceCode={selectedCode}
            communeCode={selectedCommune}
            onSelect={onSelectCommune}
            onClose={onClearCommune}
          />
        </ProvinceProfile>
      ) : (
        <Ranking properties={properties} layer={layer} breaks={breaks} onSelect={onSelect} />
      )}
    </aside>
  )
}

function ProvinceProfile({ code, onClose, children }: { code: string; onClose: () => void; children?: ReactNode }) {
  const detail = useAsync(() => fetchProvince(code), [code])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex items-start justify-between gap-3 border-b border-ink-100 p-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-accent-600">Province profile</p>
          <h2 className="truncate text-lg font-semibold text-ink-900">{detail.data?.province_name ?? code}</h2>
          {detail.data && <p className="text-sm text-ink-500">{detail.data.province_name_en}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-lg border border-ink-300 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
        >
          Close
        </button>
      </div>
      {detail.loading && <p className="p-4 text-sm text-ink-500">Loading province profile...</p>}
      {detail.error && (
        <div className="flex flex-col items-start gap-2 p-4">
          <p className="text-sm text-danger-600">Could not load province profile: {detail.error}</p>
          <button
            type="button"
            onClick={detail.reload}
            className="rounded-md bg-accent-600 px-3 py-1 text-xs font-medium text-white hover:bg-accent-500"
          >
            Retry
          </button>
        </div>
      )}
      {detail.data && (
        <div className="flex flex-col gap-4 p-4">
          <dl className="grid grid-cols-2 gap-3">
            <Figure label="Population" value={formatInteger(detail.data.population)} />
            <Figure label="Density (persons/km²)" value={formatInteger(detail.data.population_density)} />
            <Figure label="Area" value={formatArea(detail.data.area_km2)} />
            <Figure label="Unit type" value={detail.data.unit_type === 'city' ? 'Centrally governed city' : 'Province'} />
            <Figure
              label="Population rank"
              value={detail.data.population_rank ? `${detail.data.population_rank} of ${detail.data.province_count}` : '—'}
            />
            <Figure
              label="Density rank"
              value={detail.data.density_rank ? `${detail.data.density_rank} of ${detail.data.province_count}` : '—'}
            />
          </dl>
          <div className="flex flex-col gap-1 rounded-xl bg-ink-50 p-3 text-xs text-ink-600">
            <p>
              Source: {detail.data.population_source?.source_name ?? 'none'} · Statistical year{' '}
              {detail.data.statistical_year ?? '—'}
            </p>
            <p>Administrative version {detail.data.administrative_version}</p>
            <p>
              Boundaries: {detail.data.geometry_source.source_name} (MIT)
            </p>
            {detail.data.population_source?.data_status === 'mock' && (
              <strong className="font-semibold text-warning-700">MOCK DATA: not official</strong>
            )}
          </div>
          <p className="text-xs text-ink-500">
            Population and density are not an investment feasibility assessment.
          </p>
          <Link
            to={`/provinces/${detail.data.province_code}`}
            className="w-fit rounded-lg bg-accent-600 px-3 py-2 text-sm font-medium text-white hover:bg-accent-500"
          >
            View details
          </Link>
        </div>
      )}
      {children}
    </div>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-ink-100 p-3">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="mt-1 text-base font-semibold text-ink-900">{value}</dd>
    </div>
  )
}

function Ranking({
  properties,
  layer,
  breaks,
  onSelect,
}: {
  properties: ProvinceFeatureProperties[]
  layer: 'boundaries' | 'density'
  breaks: number[]
  onSelect: (code: string) => void
}) {
  const metric = layer === 'density' ? 'population_density' : 'population'
  const ranked = [...properties].sort((a, b) => (b[metric] ?? -1) - (a[metric] ?? -1))
  const label = layer === 'density' ? 'density (persons/km²)' : 'population'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-ink-100 p-4">
        <h2 className="text-sm font-semibold text-ink-900">Provinces ranked by {label}</h2>
        <p className="mt-1 text-xs text-ink-500">Select a province to open its profile.</p>
      </div>
      <ol className="flex-1 divide-y divide-ink-100 overflow-y-auto">
        {ranked.map((item, index) => {
          const value = item[metric]
          const swatch =
            layer === 'density' && value !== null ? CHOROPLETH_COLORS[classIndex(value, breaks)] : undefined
          return (
            <li key={item.province_code}>
              <button
                type="button"
                onClick={() => onSelect(item.province_code)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-accent-50"
              >
                <span className="w-6 shrink-0 text-right text-xs text-ink-500">{index + 1}</span>
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 shrink-0 rounded-sm border border-ink-200"
                  style={{ backgroundColor: swatch ?? '#8fd3c9' }}
                />
                <span className="min-w-0 flex-1 truncate text-ink-800">{item.province_name}</span>
                <span className="shrink-0 text-ink-600">{formatInteger(value)}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
