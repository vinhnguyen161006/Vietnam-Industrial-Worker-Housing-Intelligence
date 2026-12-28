import { useEffect, useMemo, useState } from 'react'

import { ScatterPlot, StackedBars } from '../charts/AnalyticsCharts'
import ChartFrame from '../charts/ChartFrame'
import ToolShell, { type MapFill, type MapToolProps } from '../map/ToolShell'
import DataTable, { type Column } from '../tables/DataTable'
import { useAsync } from '../../hooks/useAsync'
import { fetchTargetGroups, runMarketGap } from '../../services/platformService'
import type { CustomerGroup, MarketGapResponse, MarketGapRow } from '../../types/platform'
import { formatDecimal, formatInteger } from '../../utils/format'
import { CUSTOMER_GROUPS, customerInfo, weightsParam, explainGap, stabilityLabel } from '../../utils/gapText'
import { reportLink, sitesOnly, TRAVEL_PARAM, useSites } from '../../utils/sites'
import { FillLegend, PickedCommune, ReportLink } from './controls'
import GapExplanation from './GapExplanation'
import GapValidationPanel from './GapValidationPanel'

const DEFAULT_WEIGHTS = { population: 40, accessibility: 30, competition: 30 }

export default function GapTool({ onTool, onFill }: MapToolProps) {
  const { params, setParam } = useSites(TRAVEL_PARAM)
  const groups = useAsync(fetchTargetGroups, [])
  const [targets, setTargets] = useState<string[]>(() => params.get('group')?.split(',') ?? [])
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS)
  const [customer, setCustomer] = useState<CustomerGroup>('resident')
  const [result, setResult] = useState<MarketGapResponse | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const total = weights.population + weights.accessibility + weights.competition

  function reset() {
    setTargets([])
    setWeights(DEFAULT_WEIGHTS)
    setCustomer('resident')
    setResult(null)
    setState('idle')
    setError(null)
    setPicked(null)
  }

  async function run() {
    if (targets.length === 0 || total === 0) return
    const population = Math.round((weights.population / total) * 100) / 100
    const accessibility = Math.round((weights.accessibility / total) * 100) / 100
    const competition = Math.round((1 - population - accessibility) * 100) / 100
    setState('loading')
    try {
      setResult(await runMarketGap(targets, { population, accessibility, competition }, customer))
      setState('idle')
      setError(null)
    } catch (failure) {
      setState('error')
      setError(failure instanceof Error ? failure.message : 'Lỗi không xác định')
    }
  }

  const fill = useMemo<MapFill | null>(
    () => result && { values: Object.fromEntries(result.rows.map((row) => [row.commune_code, row.score])), title: 'Điểm khoảng trống', ramp: 'teal', format: formatDecimal },
    [result],
  )
  useEffect(() => {
    onFill(fill)
    return () => onFill(null)
  }, [fill, onFill])
  const picked = params.get('commune')
  const setPicked = (code: string | null) => setParam('commune', code)
  const [focusExplanation, setFocusExplanation] = useState(0)
  function explain(code: string) {
    setPicked(code)
    setFocusExplanation((value) => value + 1)
  }
  const pickedAside = result?.insufficient.find((item) => item.commune_code === picked)
  const pickedRow = result?.rows.find((row) => row.commune_code === picked)
  const shown = customerInfo(result?.customer ?? null)
  const columns: Column<MarketGapRow>[] = [
    { key: 'rank', header: 'Hạng', value: (row) => row.rank, align: 'right' },
    { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'score', header: 'Điểm', value: (row) => row.score, align: 'right', render: (row) => formatDecimal(row.score) },
    { key: 'density', header: 'Mật độ (≈)', value: (row) => row.population_density, align: 'right', render: (row) => formatInteger(row.population_density) },
    ...(shown.key === 'resident' ? [] : [{ key: 'customer', header: shown.column, value: (row: MarketGapRow) => row.customer_value, align: 'right' as const, render: (row: MarketGapRow) => formatDecimal(row.customer_value) }]),
    { key: 'road', header: 'Đường (km/km²)', value: (row) => row.road_km_per_km2, align: 'right', render: (row) => formatDecimal(row.road_km_per_km2) },
    { key: 'existing', header: 'Điểm hiện có', value: (row) => row.existing, align: 'right', render: (row) => (row.existing === 0 ? '0' : formatInteger(row.existing)) },
    { key: 'per10k', header: 'Hiện có/10.000 dân', value: (row) => row.existing_per_10k, align: 'right', render: (row) => formatDecimal(row.existing_per_10k) },
    { key: 'stable', header: 'Trong top 5', value: (row) => row.top5_count, align: 'right', render: (row) => <span title={stabilityLabel(row) ?? undefined}>{row.top5_count}/{row.scenarios}</span> },
    { key: 'range', header: 'Khoảng hạng', value: (row) => (row.best_rank === row.worst_rank ? `${row.rank}` : `${row.best_rank}–${row.worst_rank}`), align: 'right' },
    {
      key: 'why',
      header: 'Giải thích',
      value: (row) => (result ? explainGap(row, result.weights, result.rows.length, result.customer).join(' ') : null),
      render: (row) => (
        <button type="button" aria-label={`Vì sao ${row.commune_name}?`} onClick={() => explain(row.commune_code)} className="whitespace-nowrap font-medium text-brand-600 hover:underline">
          Vì sao?
        </button>
      ),
    },
  ]
  const sliders = [
    ['population', customer === 'resident' ? 'Dân số (mật độ)' : `${customerInfo(customer).part} (mật độ)`],
    ['accessibility', 'Khả năng tiếp cận (đường)'],
    ['competition', 'Cạnh tranh thấp'],
  ] as [keyof typeof weights, string][]

  const drawer = result && (
    <>
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartFrame
                title="Thành phần điểm của 10 xã, phường dẫn đầu"
                columns={['Xã, phường', shown.part, 'Tiếp cận', 'Cạnh tranh thấp']}
                rows={result.rows.slice(0, 10).map((row) => [row.commune_name, formatDecimal(row.population_score * result.weights.population), formatDecimal(row.accessibility_score * result.weights.accessibility), formatDecimal(row.competition_score * result.weights.competition)])}
              >
                <StackedBars
                  ariaLabel="Thành phần điểm khoảng trống của 10 xã, phường dẫn đầu"
                  categories={result.rows.slice(0, 10).map((row) => row.commune_name)}
                  series={[
                    { name: shown.part, color: '#1d3a63', values: result.rows.slice(0, 10).map((row) => Math.round(row.population_score * result.weights.population * 10) / 10) },
                    { name: 'Tiếp cận', color: '#0d9488', values: result.rows.slice(0, 10).map((row) => Math.round(row.accessibility_score * result.weights.accessibility * 10) / 10) },
                    { name: 'Cạnh tranh thấp', color: '#f59e0b', values: result.rows.slice(0, 10).map((row) => Math.round(row.competition_score * result.weights.competition * 10) / 10) },
                  ]}
                />
              </ChartFrame>
            <ChartFrame
              title="Mật độ dân số và mức phục vụ hiện có"
              columns={['Xã, phường', 'Mật độ (≈)', 'Hiện có/10.000 dân']}
              rows={result.rows.filter((row) => row.population_density !== null && row.existing_per_10k !== null).map((row) => [row.commune_name, formatInteger(row.population_density), formatDecimal(row.existing_per_10k)])}
            >
              <ScatterPlot
                ariaLabel="Biểu đồ phân tán mật độ dân số và số điểm hiện có trên 10.000 dân"
                points={result.rows.filter((row) => row.population_density !== null && row.existing_per_10k !== null).map((row) => ({ id: row.commune_code, label: row.commune_name, x: row.population_density ?? 0, y: row.existing_per_10k ?? 0, group: row.rank <= 10 ? 'top' : 'rest' }))}
                groups={[{ key: 'top', label: '10 xã, phường dẫn đầu', color: '#ea580c' }, { key: 'rest', label: 'Còn lại', color: '#94a3b8' }]}
                xName="Mật độ (≈ người/km²)"
                yName="Hiện có/10.000 dân"
                logX
                formatX={formatInteger}
                formatY={formatDecimal}
              />
            </ChartFrame>
            </div>
            {pickedRow && <GapExplanation row={pickedRow} weights={result.weights} total={result.rows.length} customer={result.customer} focusKey={focusExplanation} />}
            <DataTable title="Xếp hạng xã, phường" columns={columns} rows={result.rows} rowKey={(row) => row.commune_code} fileName="khoang-trong-thi-truong.csv" />
            {result.insufficient.length > 0 && (
              <section aria-label="Chưa đủ dữ liệu để xếp hạng" className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 text-sm shadow-card">
                <h2 className="text-base font-semibold text-ink-900">Chưa đủ dữ liệu để xếp hạng ({result.insufficient.length} xã, phường)</h2>
                <ul className="flex flex-wrap gap-2">
                  {result.insufficient.map((item) => (
                    <li key={item.commune_code} className="rounded-md bg-ink-50 px-2 py-1 text-ink-700">
                      {item.commune_name}: {item.reason === 'no_population' ? 'thiếu dân số' : `${formatInteger(item.poi_total)} điểm`}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <GapValidationPanel />
    </>
  )

  return (
    <ToolShell title="Khoảng trống thị trường" onClose={() => onTool(null)} onReset={reset} drawer={drawer}>
        <fieldset className="flex max-h-64 flex-col gap-1 overflow-y-auto text-sm">
          <legend className="mb-1 text-sm font-semibold text-ink-900">Loại điểm cần mở</legend>
          {groups.loading && <p className="text-xs text-ink-500">Đang tải danh sách...</p>}
          {groups.error && (
            <button type="button" onClick={groups.reload} className="text-left text-xs text-red-600 underline">
              Không tải được danh sách. Thử lại
            </button>
          )}
          {(groups.data ?? []).map(({ code, label, count }) => (
            <label key={code} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={targets.includes(code)} onChange={() => setTargets((previous) => (previous.includes(code) ? previous.filter((item) => item !== code) : [...previous, code]))} className="accent-brand-600" />
              <span className="flex-1">{label}</span>
              <span className="text-xs text-ink-500">{formatInteger(count)}</span>
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink-900">
          Khách chính
          <select value={customer} onChange={(event) => setCustomer(event.target.value as CustomerGroup)} className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900">
            {CUSTOMER_GROUPS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink-900">Trọng số</h2>
          {sliders.map(([key, label]) => (
            <label key={key} className="flex flex-col gap-1 text-xs text-ink-700">
              <span className="flex justify-between"><span>{label}</span><span className="tabular-nums">{total === 0 ? 0 : Math.round((weights[key] / total) * 100)}%</span></span>
              <input type="range" min={0} max={100} value={weights[key]} onChange={(event) => setWeights((previous) => ({ ...previous, [key]: Number(event.target.value) }))} className="accent-brand-600" />
            </label>
          ))}
        </div>
        <button type="button" onClick={run} disabled={targets.length === 0 || total === 0 || state === 'loading'} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
          {state === 'loading' ? 'Đang tính...' : 'Tính khoảng trống'}
        </button>
        {state === 'error' && <p className="text-sm text-red-600">{error}</p>}
        {targets.length === 0 && <p className="text-xs text-ink-500">Chọn ít nhất một loại điểm.</p>}
        {fill && <FillLegend fill={fill} />}
        {pickedRow && <PickedCommune name={pickedRow.commune_name} value={`Hạng ${pickedRow.rank} · ${formatDecimal(pickedRow.score)} điểm`} onOpen={() => onTool(null)} />}
        {pickedAside && <PickedCommune name={pickedAside.commune_name} value="Chưa đủ dữ liệu để xếp hạng" onOpen={() => onTool(null)} />}
        {result && (
          <ol aria-label="Năm xã, phường đứng đầu" className="flex flex-col">
            {result.rows.slice(0, 5).map((row) => (
              <li key={row.commune_code}>
                <button type="button" onClick={() => setPicked(row.commune_code)} className="flex w-full justify-between gap-2 border-t border-ink-100 py-1.5 text-left hover:bg-ink-50">
                  <span>
                    {row.rank}. {row.commune_name}
                  </span>
                  <span className="tabular-nums">{formatDecimal(row.score)} điểm</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {result && <ReportLink to={reportLink(sitesOnly(params), { groups: result.target_groups.join(','), w: weightsParam(result.weights), ...(result.customer === 'resident' ? {} : { c: result.customer }) })} />}
    </ToolShell>
  )
}
