import { useNavigate, useParams, Link } from 'react-router-dom'

import ProvinceBarChart from '../components/charts/ProvinceBarChart'
import AsyncBlock from '../components/common/AsyncBlock'
import DatasetMeta from '../components/common/DatasetMeta'
import BoundaryLayer from '../components/map/BoundaryLayer'
import ProvinceMap from '../components/map/ProvinceMap'
import ChartCard from '../components/dashboard/ChartCard'
import KpiCard from '../components/dashboard/KpiCard'
import StatusPanel from '../components/common/StatusPanel'
import PlannedSections from '../components/province/PlannedSections'
import { useAsync } from '../hooks/useAsync'
import { fetchPopulation } from '../services/populationService'
import { fetchProvince, fetchProvinceGeoJson } from '../services/provinceService'
import type { SourceRef } from '../types/dataSource'
import type { ProvinceDetail as ProvinceDetailData } from '../types/province'
import { formatArea, formatDecimal, formatInteger } from '../utils/format'

const HIGHLIGHT_STROKE = '#0f766e'
const DEFAULT_STYLE = { color: '#1e3a5f', weight: 1, fillColor: '#93c5fd', fillOpacity: 0.25 }
const SELECTED_STYLE = { color: HIGHLIGHT_STROKE, weight: 3, fillColor: '#0d9488', fillOpacity: 0.55 }

function styleFor(_properties: object, selected: boolean) {
  return selected ? SELECTED_STYLE : DEFAULT_STYLE
}

export default function ProvinceDetailPage() {
  const { provinceCode = '' } = useParams()
  return <ProvinceDetailContent key={provinceCode} provinceCode={provinceCode} />
}

function ProvinceDetailContent({ provinceCode }: { provinceCode: string }) {
  const navigate = useNavigate()
  const detail = useAsync(() => fetchProvince(provinceCode), [provinceCode])
  const population = useAsync(() => fetchPopulation({ page_size: 100, sort_by: 'province_code' }), [])
  const boundaries = useAsync(fetchProvinceGeoJson, [])

  return (
    <div className="flex flex-col gap-6">
      <nav className="flex flex-wrap gap-3 text-sm">
        <Link to="/explorer" className="font-medium text-accent-600 hover:underline">
          ← Back to explorer
        </Link>
      </nav>

      <AsyncBlock
        state={detail}
        loadingText="Loading province..."
        emptyText="Province not found."
        notFound={
          <StatusPanel compact>
            Province {provinceCode} was not found.{' '}
            <Link to="/explorer" className="font-medium text-accent-600 hover:underline">
              Open Data Explorer
            </Link>
          </StatusPanel>
        }
      >
        {(province) => (
          <>
            <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900">{province.province_name}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {province.province_name_en} · code {province.province_code} · {province.unit_type} · administrative
                  version {province.administrative_version}
                </p>
              </div>
              <Link
                to={`/map?province=${province.province_code}`}
                className="rounded-lg bg-accent-600 px-4 py-2 text-sm font-medium text-white hover:bg-accent-500"
              >
                View on map
              </Link>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Province figures">
              <KpiCard
                label="Population"
                value={formatInteger(province.population)}
                detail={`Rank ${province.population_rank ?? '—'} of ${province.province_count}`}
              />
              <KpiCard label="Area" value={formatArea(province.area_km2)} />
              <KpiCard
                label="Density"
                value={`${formatDecimal(province.population_density)}`}
                detail={`persons/km² · rank ${province.density_rank ?? '—'} of ${province.province_count}`}
              />
              <KpiCard label="Statistical year" value={String(province.statistical_year ?? '—')} />
            </section>

            <div className="grid gap-6 xl:grid-cols-2">
              <ChartCard title="Location" description="Highlighted boundary. Click another province to open it.">
                <div className="h-[340px]">
                  <AsyncBlock state={boundaries} loadingText="Loading boundaries..." emptyText="No boundary data.">
                    {(collection) => (
                      <ProvinceMap>
                        <BoundaryLayer
                          data={collection}
                          getId={(properties) => properties.province_code}
                          selectedId={province.province_code}
                          onSelect={(code) => navigate(`/provinces/${code}`)}
                          styleFor={styleFor}
                        />
                      </ProvinceMap>
                    )}
                  </AsyncBlock>
                </div>
              </ChartCard>

              <SourcesCard province={province} />
            </div>

            <AsyncBlock
              state={population}
              loadingText="Loading province comparison..."
              emptyText="No population data available."
              isEmpty={(data) => data.items.length === 0}
            >
              {(data) => {
                const withPopulation = data.items.filter((item) => item.population !== null)
                const withDensity = data.items.filter((item) => item.population_density !== null)
                return (
                  <div className="grid gap-6 xl:grid-cols-2">
                    <ChartCard
                      title="Population across provinces"
                      description="Highlighted bar shows this province."
                    >
                      <ProvinceBarChart
                        items={[...withPopulation]
                          .sort((a, b) => (b.population ?? 0) - (a.population ?? 0))
                          .map((item) => ({ code: item.province_code, name: item.province_name, value: item.population ?? 0 }))}
                        format={formatInteger}
                        valueLabel="Population"
                        highlightCode={province.province_code}
                        height={680}
                        onSelect={(code) => navigate(`/provinces/${code}`)}
                      />
                      <DatasetMeta meta={data.meta} />
                    </ChartCard>
                    <ChartCard title="Density across provinces" description="Persons per km², highest first.">
                      <ProvinceBarChart
                        items={[...withDensity]
                          .sort((a, b) => (b.population_density ?? 0) - (a.population_density ?? 0))
                          .map((item) => ({
                            code: item.province_code,
                            name: item.province_name,
                            value: item.population_density ?? 0,
                          }))}
                        format={formatInteger}
                        valueLabel="Density (persons/km²)"
                        highlightCode={province.province_code}
                        height={680}
                        onSelect={(code) => navigate(`/provinces/${code}`)}
                      />
                      <DatasetMeta meta={data.meta} />
                    </ChartCard>
                  </div>
                )
              }}
            </AsyncBlock>

            <PlannedSections />
          </>
        )}
      </AsyncBlock>
    </div>
  )
}

function SourcesCard({ province }: { province: ProvinceDetailData }) {
  const isMock =
    province.population_source?.data_status === 'mock' || province.geometry_source.data_status === 'mock'
  return (
    <ChartCard title="Sources" description="Each dataset shows its provenance and status.">
      <div className="flex flex-col gap-4 text-sm text-slate-700">
        <SourceBlock label="Population" source={province.population_source} />
        <SourceBlock label="Boundary" source={province.geometry_source} />
        {isMock && <p className="text-xs font-semibold text-amber-700">MOCK DATA: not official</p>}
        <p className="text-xs text-slate-500">
          Label point (for the map popup): {province.label_point.lat.toFixed(4)}, {province.label_point.lng.toFixed(4)}
        </p>
      </div>
    </ChartCard>
  )
}

function SourceBlock({ label, source }: { label: string; source: SourceRef | null }) {
  if (!source) {
    return (
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p>No source recorded.</p>
      </div>
    )
  }
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="font-medium text-slate-900">{source.source_name}</p>
      <p className="text-xs text-slate-500">
        {source.publisher} · statistical year {source.statistical_year} · administrative version{' '}
        {source.administrative_version} · status {source.data_status} · collected {source.collection_date}
      </p>
      <a href={source.source_url} target="_blank" rel="noreferrer" className="text-xs text-accent-600 hover:underline">
        Source link
      </a>
    </div>
  )
}
