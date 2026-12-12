import { useCallback, useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import ProvinceBarChart from '../components/charts/ProvinceBarChart'
import ScoreBreakdownChart from '../components/charts/ScoreBreakdownChart'
import AsyncBlock from '../components/common/AsyncBlock'
import DatasetMeta from '../components/common/DatasetMeta'
import ProvincePicker from '../components/common/ProvincePicker'
import StatusPanel from '../components/common/StatusPanel'
import ChartCard from '../components/dashboard/ChartCard'
import { useAsync } from '../hooks/useAsync'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { compareProvinces, fetchScoreRankings } from '../services/decisionSupportService'
import type { IndicatorInfo, ScoreResponse, ScoreWeights } from '../types/decisionSupport'
import { formatDecimal, formatInteger } from '../utils/format'
import { parseProvinceCodes } from '../utils/params'

const DEFAULT_WEIGHT = 0.5
const POPULATION_KEY = 'population'
const DENSITY_KEY = 'population_density'
const SCORE_NAMES: Record<string, string> = {
  [POPULATION_KEY]: 'PopulationScore',
  [DENSITY_KEY]: 'DensityScore',
}

const LIMITATIONS = [
  'Population counts residents, not industrial workers, so it does not measure labour demand.',
  'Province-level density hides concentrated industrial clusters and urban cores inside each province.',
  'Only population and area are used. Industrial zones, worker demand, housing supply, rents and transport are not included.',
  'Only one statistical year (2025) is scored, and the weights 0.5 / 0.5 are a default, not a calibrated choice.',
  'Min-max scaling is sensitive to outliers: Hồ Chí Minh and Hà Nội stretch the scale, so most provinces score low on population.',
]

const PLANNED_INDICATORS = ['Industrial zones', 'Worker demand', 'Housing supply', 'Accessibility']

function parseWeight(value: string | null): number {
  if (!value) return DEFAULT_WEIGHT
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return DEFAULT_WEIGHT
  return Math.round(parsed * 20) / 20
}

function toWeights(populationWeight: number): ScoreWeights {
  return {
    population_weight: Number(populationWeight.toFixed(2)),
    density_weight: Number((1 - populationWeight).toFixed(2)),
  }
}

function formatScore(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toFixed(1)
}

function formatIndicatorValue(key: string, value: number | null | undefined): string {
  return key === POPULATION_KEY ? formatInteger(value) : formatDecimal(value)
}

function findIndicator(indicators: IndicatorInfo[], key: string): IndicatorInfo | undefined {
  return indicators.find((indicator) => indicator.key === key)
}

export default function DecisionSupportPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const populationWeight = parseWeight(searchParams.get('wp'))
  const compare = parseProvinceCodes(searchParams.get('compare'))
  const compareKey = compare.join(',')
  const debouncedWeight = useDebouncedValue(populationWeight, 300)

  const ranking = useAsync(() => fetchScoreRankings(toWeights(debouncedWeight)), [debouncedWeight])
  const comparison = useAsync<ScoreResponse | null>(
    () => (compare.length < 2 ? Promise.resolve(null) : compareProvinces(compare, toWeights(debouncedWeight))),
    [compareKey, debouncedWeight],
  )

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

  const pickerOptions = useMemo(
    () =>
      (ranking.data?.items ?? []).map((item) => ({ province_code: item.province_code, province_name: item.province_name })),
    [ranking.data],
  )

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2 rounded-2xl border border-accent-600/30 bg-accent-600/5 p-5">
        <h2 className="text-sm font-semibold text-slate-900">Preliminary market screening score</h2>
        <p className="text-sm text-slate-700">
          This score ranks provinces by population and population density only. It is not an investment feasibility
          assessment and must not be used alone for site or investment decisions.
        </p>
      </section>

      <section className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Method</h2>
        <AsyncBlock state={ranking} loadingText="Calculating scores..." emptyText="No scores available." isEmpty={(data) => data.items.length === 0}>
          {(data) => (
            <div className="flex flex-col gap-4 text-sm text-slate-700">
              <p className="rounded-lg bg-slate-50 px-4 py-3 font-mono text-slate-900">
                Score = {formatDecimal(data.weights.population_weight)} × PopulationScore +{' '}
                {formatDecimal(data.weights.density_weight)} × DensityScore
              </p>
              <p>
                Each indicator is min-max scaled across all {data.province_count} provinces in{' '}
                {data.meta.statistical_year}: IndicatorScore = (value − min) ÷ (max − min) × 100.
              </p>
              <ul className="flex flex-col gap-1">
                {data.indicators.map((indicator) => (
                  <li key={indicator.key}>
                    <span className="font-medium text-slate-900">{SCORE_NAMES[indicator.key]}</span> uses{' '}
                    {indicator.label.toLowerCase()} ({indicator.unit}); national min{' '}
                    {formatIndicatorValue(indicator.key, indicator.min)}, max{' '}
                    {formatIndicatorValue(indicator.key, indicator.max)}.
                  </li>
                ))}
              </ul>
            </div>
          )}
        </AsyncBlock>

        <div className="flex flex-wrap items-center gap-4">
          <label htmlFor="population-weight" className="text-sm font-medium text-slate-900">
            Population weight
          </label>
          <input
            id="population-weight"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={populationWeight}
            onChange={(event) => {
              const value = Number(event.target.value)
              setParams({ wp: value === DEFAULT_WEIGHT ? null : value.toFixed(2) })
            }}
            className="min-w-[200px] flex-1 accent-accent-600"
          />
          <span className="text-sm tabular-nums text-slate-700">
            Population {populationWeight.toFixed(2)} · Density {(1 - populationWeight).toFixed(2)}
          </span>
          <button
            type="button"
            disabled={populationWeight === DEFAULT_WEIGHT}
            onClick={() => setParams({ wp: null })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Reset to 0.5 / 0.5
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Limits of population data</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
              {LIMITATIONS.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Indicators not included yet</h3>
            <div className="grid grid-cols-2 gap-2">
              {PLANNED_INDICATORS.map((name) => (
                <div key={name} className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm">
                  <div className="font-medium text-slate-800">{name}</div>
                  <div className="text-xs text-slate-500">Not available in the MVP</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Ranking</h2>
        <AsyncBlock state={ranking} loadingText="Calculating scores..." emptyText="No scores available." isEmpty={(data) => data.items.length === 0}>
          {(data) => (
            <div className="grid gap-6 xl:grid-cols-[1fr_1.5fr]">
              <ProvinceBarChart
                items={data.items.map((item) => ({
                  code: item.province_code,
                  name: item.province_name,
                  value: item.score ?? 0,
                }))}
                format={formatScore}
                valueLabel="Score (0–100)"
                height={Math.max(360, data.items.length * 24 + 40)}
                onSelect={(code) => navigate(`/provinces/${code}`)}
              />
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-medium">#</th>
                      <th scope="col" className="py-2 pr-3 font-medium">Province</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Population</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Density</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">PopulationScore</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">DensityScore</th>
                      <th scope="col" className="py-2 text-right font-medium">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((item) => (
                      <tr key={item.province_code}>
                        <td className="py-1.5 pr-3 tabular-nums text-slate-500">{item.rank ?? '—'}</td>
                        <td className="py-1.5 pr-3">
                          <Link to={`/provinces/${item.province_code}`} className="hover:text-accent-600 hover:underline">
                            {item.province_name}
                          </Link>
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatInteger(item.indicators[POPULATION_KEY]?.value)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatDecimal(item.indicators[DENSITY_KEY]?.value)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatScore(item.indicators[POPULATION_KEY]?.score)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatScore(item.indicators[DENSITY_KEY]?.score)}
                        </td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">{formatScore(item.score)}</td>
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
        <ProvincePicker
          options={pickerOptions}
          selected={compare}
          onChange={(codes) => setParams({ compare: codes.join(',') || null })}
        />
        {compare.length < 2 ? (
          <StatusPanel compact>Select at least two provinces to compare.</StatusPanel>
        ) : (
          <AsyncBlock state={comparison} loadingText="Calculating comparison..." emptyText="No comparison available.">
            {(data) => (data ? <ComparisonView data={data} onSelect={(code) => navigate(`/provinces/${code}`)} /> : null)}
          </AsyncBlock>
        )}
      </section>
    </div>
  )
}

function ComparisonView({ data, onSelect }: { data: ScoreResponse; onSelect: (code: string) => void }) {
  const populationInfo = findIndicator(data.indicators, POPULATION_KEY)
  const densityInfo = findIndicator(data.indicators, DENSITY_KEY)

  return (
    <>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Indicator</th>
                {data.items.map((item) => (
                  <th key={item.province_code} scope="col" className="py-2 pr-4 text-right font-medium">
                    {item.province_name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <ComparisonRow
                label={`Population (${populationInfo?.unit ?? 'persons'})`}
                values={data.items.map((item) => formatInteger(item.indicators[POPULATION_KEY]?.value))}
              />
              <ComparisonRow
                label={`Density (${densityInfo?.unit ?? 'persons/km²'})`}
                values={data.items.map((item) => formatDecimal(item.indicators[DENSITY_KEY]?.value))}
              />
              <ComparisonRow
                label="PopulationScore (0–100)"
                values={data.items.map((item) => formatScore(item.indicators[POPULATION_KEY]?.score))}
              />
              <ComparisonRow
                label="DensityScore (0–100)"
                values={data.items.map((item) => formatScore(item.indicators[DENSITY_KEY]?.score))}
              />
              <ComparisonRow
                label={`Population contribution (${formatDecimal(data.weights.population_weight)} ×)`}
                values={data.items.map((item) => formatScore(item.indicators[POPULATION_KEY]?.contribution))}
              />
              <ComparisonRow
                label={`Density contribution (${formatDecimal(data.weights.density_weight)} ×)`}
                values={data.items.map((item) => formatScore(item.indicators[DENSITY_KEY]?.contribution))}
              />
              <ComparisonRow label="Score" values={data.items.map((item) => formatScore(item.score))} strong />
              <ComparisonRow label="National rank" values={data.items.map((item) => String(item.rank ?? '—'))} />
            </tbody>
          </table>
        </div>
        <ChartCard title="Score breakdown" description="Stacked contributions; the total bar length equals the score.">
          <ScoreBreakdownChart
            items={data.items.map((item) => ({
              code: item.province_code,
              name: item.province_name,
              populationContribution: item.indicators[POPULATION_KEY]?.contribution ?? null,
              densityContribution: item.indicators[DENSITY_KEY]?.contribution ?? null,
            }))}
            populationLabel="Population contribution"
            densityLabel="Density contribution"
            height={Math.max(200, data.items.length * 60 + 80)}
            onSelect={onSelect}
          />
        </ChartCard>
      </div>
      <DatasetMeta meta={data.meta} />
    </>
  )
}

function ComparisonRow({ label, values, strong = false }: { label: string; values: string[]; strong?: boolean }) {
  return (
    <tr>
      <th scope="row" className={`py-2 pr-4 text-left text-slate-900 ${strong ? 'font-semibold' : 'font-medium'}`}>
        {label}
      </th>
      {values.map((value, index) => (
        <td key={index} className={`py-2 pr-4 text-right tabular-nums ${strong ? 'font-semibold' : ''}`}>
          {value}
        </td>
      ))}
    </tr>
  )
}
