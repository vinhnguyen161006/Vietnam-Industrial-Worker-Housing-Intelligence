import { useCallback, useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import ProvinceBarChart from '../components/charts/ProvinceBarChart'
import AsyncBlock from '../components/common/AsyncBlock'
import DatasetMeta from '../components/common/DatasetMeta'
import StatusPanel from '../components/common/StatusPanel'
import ChartCard from '../components/dashboard/ChartCard'
import { useAsync } from '../hooks/useAsync'
import { fetchPopulation, fetchRankings, fetchStatistics } from '../services/populationService'
import type { PopulationRecord, RankingMetric, SortOrder } from '../types/population'
import { formatDecimal, formatInteger } from '../utils/format'
import { METRIC_LABELS, METRIC_UNITS, formatMetric } from '../utils/metrics'

const METRICS: RankingMetric[] = ['population', 'population_density', 'area_km2']
const MAX_COMPARE = 5

function parseMetric(value: string | null): RankingMetric {
  return METRICS.find((metric) => metric === value) ?? 'population'
}

function parseOrder(value: string | null): SortOrder {
  return value === 'asc' ? 'asc' : 'desc'
}

function parseCodes(value: string | null): string[] {
  if (!value) return []
  const codes = value.split(',').filter((code) => /^\d{2}$/.test(code))
  return [...new Set(codes)].slice(0, MAX_COMPARE)
}

export default function PopulationAnalyticsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const metric = parseMetric(searchParams.get('metric'))
  const order = parseOrder(searchParams.get('order'))
  const compare = parseCodes(searchParams.get('compare'))

  const statistics = useAsync(fetchStatistics, [])
  const ranking = useAsync(() => fetchRankings(metric, order, 100), [metric, order])
  const population = useAsync(() => fetchPopulation({ page_size: 100, sort_by: 'province_name' }), [])

  const setParams = useCallback(
    (changes: Record<string, string | null>) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        Object.entries(changes).forEach(([key, value]) => {
          if (value === null) next.delete(key)
          else next.set(key, value)
        })
        return next
      })
    },
    [setSearchParams],
  )

  const selectedRecords = useMemo(() => {
    const records = population.data?.items ?? []
    return compare
      .map((code) => records.find((record) => record.province_code === code))
      .filter((record): record is PopulationRecord => record !== undefined)
  }, [compare, population.data])

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Statistics</h2>
        <AsyncBlock
          state={statistics}
          loadingText="Loading statistics..."
          emptyText="No statistics available."
          isEmpty={(data) => data.province_count === 0}
        >
          {(data) => (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">Indicator</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Min</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Median</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Mean</th>
                      <th scope="col" className="py-2 text-right font-medium">Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(['population', 'population_density'] as const).map((key) => {
                      const summary = data[key]
                      return (
                        <tr key={key}>
                          <th scope="row" className="py-2 pr-4 text-left font-medium text-slate-900">
                            {METRIC_LABELS[key]} ({METRIC_UNITS[key]})
                          </th>
                          <td className="py-2 pr-4 text-right tabular-nums">
                            {formatMetric(key, summary.min)}
                            <div className="text-xs text-slate-500">{summary.min_province.province_name}</div>
                          </td>
                          <td className="py-2 pr-4 text-right tabular-nums">{formatMetric(key, summary.median)}</td>
                          <td className="py-2 pr-4 text-right tabular-nums">{formatMetric(key, summary.mean)}</td>
                          <td className="py-2 text-right tabular-nums">
                            {formatMetric(key, summary.max)}
                            <div className="text-xs text-slate-500">{summary.max_province.province_name}</div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-slate-600">
                Total population {formatInteger(data.total_population)} persons · total area{' '}
                {formatDecimal(data.total_area_km2)} km² · national density {formatDecimal(data.national_density)}{' '}
                persons/km² (total population ÷ total area).
              </p>
              <DatasetMeta meta={data.meta} />
            </>
          )}
        </AsyncBlock>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Ranking</h2>
          <div className="flex flex-wrap gap-2">
            <div role="group" aria-label="Metric" className="flex gap-2">
              {METRICS.map((option) => (
                <ToggleButton
                  key={option}
                  active={metric === option}
                  onClick={() => setParams({ metric: option === 'population' ? null : option })}
                >
                  {METRIC_LABELS[option]}
                </ToggleButton>
              ))}
            </div>
            <div role="group" aria-label="Order" className="flex gap-2">
              <ToggleButton active={order === 'desc'} onClick={() => setParams({ order: null })}>
                Highest first
              </ToggleButton>
              <ToggleButton active={order === 'asc'} onClick={() => setParams({ order: 'asc' })}>
                Lowest first
              </ToggleButton>
            </div>
          </div>
        </div>
        <AsyncBlock
          state={ranking}
          loadingText="Loading ranking..."
          emptyText="No ranking available."
          isEmpty={(data) => data.items.length === 0}
        >
          {(data) => (
            <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
              <div>
                <ProvinceBarChart
                  items={data.items.map((item) => ({ code: item.province_code, name: item.province_name, value: item.value }))}
                  format={(value) => formatMetric(metric, value)}
                  valueLabel={`${METRIC_LABELS[metric]} (${METRIC_UNITS[metric]})`}
                  height={Math.max(360, data.items.length * 24 + 40)}
                  onSelect={(code) => navigate(`/provinces/${code}`)}
                />
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-medium">#</th>
                      <th scope="col" className="py-2 pr-3 font-medium">Province</th>
                      <th scope="col" className="py-2 text-right font-medium">{METRIC_LABELS[metric]}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((item) => (
                      <tr key={item.province_code}>
                        <td className="py-1.5 pr-3 tabular-nums text-slate-500">{item.rank}</td>
                        <td className="py-1.5 pr-3">
                          <Link to={`/provinces/${item.province_code}`} className="hover:text-accent-600 hover:underline">
                            {item.province_name}
                          </Link>
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{formatMetric(metric, item.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <DatasetMeta meta={data.meta} />
              </div>
            </div>
          )}
        </AsyncBlock>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Comparison</h2>
        <AsyncBlock state={population} loadingText="Loading provinces..." emptyText="No provinces available.">
          {(data) => (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {selectedRecords.map((record) => (
                  <span
                    key={record.province_code}
                    className="inline-flex items-center gap-2 rounded-full bg-accent-600/10 px-3 py-1 text-sm text-slate-800"
                  >
                    {record.province_name}
                    <button
                      type="button"
                      aria-label={`Remove ${record.province_name}`}
                      onClick={() =>
                        setParams({
                          compare: compare.filter((code) => code !== record.province_code).join(',') || null,
                        })
                      }
                      className="text-slate-500 hover:text-slate-900"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <span className="sr-only">Add province to comparison</span>
                  <select
                    value=""
                    disabled={compare.length >= MAX_COMPARE}
                    onChange={(event) => {
                      const code = event.target.value
                      if (code) setParams({ compare: [...compare, code].join(',') })
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm disabled:opacity-50"
                  >
                    <option value="">
                      {compare.length >= MAX_COMPARE ? `Maximum ${MAX_COMPARE} provinces` : 'Add a province…'}
                    </option>
                    {data.items
                      .filter((record) => !compare.includes(record.province_code))
                      .map((record) => (
                        <option key={record.province_code} value={record.province_code}>
                          {record.province_name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              {selectedRecords.length < 2 ? (
                <StatusPanel compact>Select at least two provinces to compare.</StatusPanel>
              ) : (
                <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th scope="col" className="py-2 pr-4 font-medium">Indicator</th>
                          {selectedRecords.map((record) => (
                            <th key={record.province_code} scope="col" className="py-2 pr-4 text-right font-medium">
                              {record.province_name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <CompareRow label="Population (persons)" values={selectedRecords.map((r) => formatInteger(r.population))} />
                        <CompareRow label="Area (km²)" values={selectedRecords.map((r) => formatMetric('area_km2', r.area_km2))} />
                        <CompareRow
                          label="Density (persons/km²)"
                          values={selectedRecords.map((r) => formatDecimal(r.population_density))}
                        />
                        <CompareRow label="Population rank" values={selectedRecords.map((r) => String(r.population_rank ?? '—'))} />
                        <CompareRow label="Density rank" values={selectedRecords.map((r) => String(r.density_rank ?? '—'))} />
                      </tbody>
                    </table>
                  </div>
                  <div className="grid gap-4">
                    <ChartCard title="Population">
                      <ProvinceBarChart
                        items={selectedRecords.map((r) => ({ code: r.province_code, name: r.province_name, value: r.population ?? 0 }))}
                        format={formatInteger}
                        valueLabel="Population"
                        height={180}
                        onSelect={(code) => navigate(`/provinces/${code}`)}
                      />
                    </ChartCard>
                    <ChartCard title="Density (persons/km²)">
                      <ProvinceBarChart
                        items={selectedRecords.map((r) => ({
                          code: r.province_code,
                          name: r.province_name,
                          value: r.population_density ?? 0,
                        }))}
                        format={formatInteger}
                        valueLabel="Density"
                        height={180}
                        onSelect={(code) => navigate(`/provinces/${code}`)}
                      />
                    </ChartCard>
                  </div>
                </div>
              )}
              <DatasetMeta meta={data.meta} />
            </>
          )}
        </AsyncBlock>
      </section>
    </div>
  )
}

function ToggleButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
        active ? 'bg-accent-600 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  )
}

function CompareRow({ label, values }: { label: string; values: string[] }) {
  return (
    <tr>
      <th scope="row" className="py-2 pr-4 text-left font-medium text-slate-900">
        {label}
      </th>
      {values.map((value, index) => (
        <td key={index} className="py-2 pr-4 text-right tabular-nums">
          {value}
        </td>
      ))}
    </tr>
  )
}
