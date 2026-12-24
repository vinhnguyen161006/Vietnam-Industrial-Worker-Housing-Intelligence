import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { BoxPlot, MultiRadar } from '../components/charts/AnalyticsCharts'
import BarList from '../components/charts/BarList'
import { ParallelChart, SlopeChart } from '../components/charts/MoreCharts'
import ChartFrame from '../components/charts/ChartFrame'
import CriteriaRadar from '../components/charts/CriteriaRadar'
import { CriteriaContribution, ScoreHistogram, scoreBinLabels } from '../components/charts/HousingCharts'
import TornadoChart from '../components/charts/TornadoChart'
import { CRITERION_COLORS } from '../components/charts/theme'
import StatusPanel from '../components/common/StatusPanel'
import ViewSwitcher, { useView } from '../components/common/ViewSwitcher'
import CommuneValueMap from '../components/map/CommuneValueMap'
import TopCommunesTable from '../components/tables/TopCommunesTable'
import { useAsync } from '../hooks/useAsync'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { fetchScores, fetchSensitivity } from '../services/scoringService'
import type { CriterionKey, ScoredCommune, ScoreRequest, SensitivityResponse } from '../types/scoring'
import { FOCUS_NAME } from '../utils/focus'
import { formatDecimal, formatInteger } from '../utils/format'
import { ASSUMPTION_LABELS, CRITERION_LABELS, CRITERION_ORDER, CRITERION_SHORT } from '../utils/labels'
import { strengthText, weaknessText } from '../utils/scoringText'

type Weights = Record<CriterionKey, number>
type Scenario = { r: number; T: number; k: number | null; persons_per_unit: number }
type SliderKey = 'r' | 'T' | 'persons_per_unit' | 'k'

const PRESETS: { name: string; weights: Weights }[] = [
  { name: 'Cân bằng', weights: { allocated_gap: 33, access: 17, labour_pool: 22, rent: 11, competition: 17 } },
  { name: 'Ưu tiên nhu cầu', weights: { allocated_gap: 45, access: 20, labour_pool: 15, rent: 5, competition: 15 } },
  { name: 'Ưu tiên giá thuê', weights: { allocated_gap: 25, access: 15, labour_pool: 10, rent: 35, competition: 15 } },
  { name: 'Ít cạnh tranh', weights: { allocated_gap: 25, access: 15, labour_pool: 10, rent: 5, competition: 45 } },
]
const DEFAULT_SCENARIO: Scenario = { r: 0.6, T: 30, k: null, persons_per_unit: 2.5 }
const MANUAL_K = 1.3
const SCENARIO_RANGES: Record<Exclude<SliderKey, 'k'>, { min: number; max: number; step: number }> = {
  r: { min: 0.1, max: 1, step: 0.05 },
  T: { min: 5, max: 60, step: 1 },
  persons_per_unit: { min: 1, max: 6, step: 0.5 },
}
const K_RANGE = { min: 1, max: 2, step: 0.05 }
const LIST_SIZE = 20
const ALL_COMMUNES = 400
const TOP_COLORS = ['#1565c0', '#ea580c', '#0d9488', '#7c3aed', '#be185d', '#ca8a04', '#475569', '#16a34a', '#dc2626', '#0891b2']
const VIEWS = [
  { key: 'ranking', label: 'Xếp hạng tổng hợp' },
  { key: 'breakdown', label: 'Phân rã điểm' },
  { key: 'scenario', label: 'Kịch bản' },
] as const

export default function ScoringPage() {
  const [view, setView] = useView(VIEWS)
  const [weights, setWeights] = useState<Weights>(PRESETS[0].weights)
  const [scenario, setScenario] = useState<Scenario>(DEFAULT_SCENARIO)
  const [commune, setCommune] = useState<string | null>(null)

  const request = useDebouncedValue<ScoreRequest>(
    { weights, scenario, top_n: ALL_COMMUNES, commune: commune ?? undefined },
    300,
  )
  const requestKey = JSON.stringify(request)
  const scores = useAsync(() => fetchScores(request), [requestKey])
  const baseline = useAsync(() => (view === 'scenario' ? fetchScores({ weights: PRESETS[0].weights, scenario: DEFAULT_SCENARIO, top_n: ALL_COMMUNES }) : Promise.resolve(null)), [view === 'scenario'])
  const sensitivity = useAsync(
    () => (commune && view !== 'scenario' ? fetchSensitivity({ ...request, top_n: 10, commune }) : Promise.resolve(null)),
    [requestKey, commune, view === 'scenario'],
  )

  const weightSum = useMemo(() => CRITERION_ORDER.reduce((sum, key) => sum + weights[key], 0), [weights])
  const share = (key: CriterionKey) => (weightSum > 0 ? Math.round((weights[key] / weightSum) * 100) : 0)
  const activePreset = PRESETS.find((preset) => CRITERION_ORDER.every((key) => preset.weights[key] === weights[key]))?.name
  const allItems = useMemo(() => scores.data?.items ?? [], [scores.data])
  const items = allItems.slice(0, LIST_SIZE)
  const selected = commune ? (scores.data?.selected ?? allItems.find((item) => item.commune_code === commune) ?? null) : null
  const scoreValues = useMemo(() => Object.fromEntries(allItems.map((item) => [item.commune_code, Math.round(item.score)])), [allItems])

  const reset = () => {
    setWeights(PRESETS[0].weights)
    setScenario(DEFAULT_SCENARIO)
  }

  const detail = commune && selected && (
    <CommuneDetail item={selected} total={scores.data?.total ?? 0} sensitivity={sensitivity.data} onClose={() => setCommune(null)} />
  )

  const rankingView = (
    <>
      {items.length > 0 && (
        <section aria-label="Xã nên ưu tiên" className="grid gap-4 md:grid-cols-3">
          {items.slice(0, 3).map((item) => (
            <button
              key={item.commune_code}
              type="button"
              onClick={() => setCommune(item.commune_code)}
              className={`flex items-center gap-4 rounded-xl border bg-white p-4 text-left shadow-card transition-colors hover:border-brand-500 ${
                commune === item.commune_code ? 'border-brand-600' : 'border-ink-100'
              }`}
            >
              <ScoreRing score={item.score} />
              <span className="min-w-0">
                <span className="block text-xs text-ink-500">
                  Hạng {item.rank}/{formatInteger(scores.data?.total)} · {FOCUS_NAME}
                </span>
                <span className="block truncate text-lg font-semibold text-ink-900">{item.commune_name}</span>
                <span className="block text-sm text-ink-600">{strengthText(item)}</span>
              </span>
            </button>
          ))}
        </section>
      )}
      {detail}
      {items.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-4">
            <section aria-label="Bản đồ điểm" className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <h2 className="text-base font-semibold text-ink-900">Bản đồ điểm</h2>
              <CommuneValueMap values={scoreValues} legendTitle="Điểm (0–100)" ramp="blue" selected={commune} onSelect={setCommune} height="h-[26rem]" />
              <p className="text-xs text-ink-500">Bấm một xã, phường để xem điểm từng tiêu chí.</p>
            </section>
            <ChartFrame
              title="Phân bố điểm theo tiêu chí"
              subtitle="Điểm 0–100 của từng tiêu chí; hộp là khoảng giữa 50% xã, phường"
              columns={['Tiêu chí', 'Trung vị']}
              rows={CRITERION_ORDER.map((key) => {
                const list = allItems.map((item) => item.criteria.find((entry) => entry.criterion === key)?.scaled ?? 0).sort((a, b) => a - b)
                return [CRITERION_LABELS[key], formatInteger(list[Math.floor(list.length / 2)])]
              })}
            >
              <BoxPlot ariaLabel="Phân bố điểm thành phần theo tiêu chí" yName="Điểm" groups={CRITERION_ORDER.map((key) => ({ label: CRITERION_SHORT[key], color: CRITERION_COLORS[key], values: allItems.map((item) => item.criteria.find((entry) => entry.criterion === key)?.scaled ?? 0) }))} />
            </ChartFrame>
            <ChartFrame title="Phân bố điểm" subtitle="Số xã, phường theo khoảng điểm" columns={['Khoảng điểm', 'Số xã']} rows={scoreBinLabels((scores.data?.histogram ?? []).length).map((label, index) => [label, scores.data?.histogram[index] ?? 0])}>
              <ScoreHistogram counts={scores.data?.histogram ?? []} />
            </ChartFrame>
          </div>
          <RankingList items={items} commune={commune} busy={scores.loading} onSelect={setCommune} />
        </div>
      )}
    </>
  )

  const contributionTotals = CRITERION_ORDER.map((key) => ({
    id: key,
    label: CRITERION_LABELS[key],
    color: CRITERION_COLORS[key],
    value: items.length ? Math.round((items.reduce((total, item) => total + (item.criteria.find((entry) => entry.criterion === key)?.contribution ?? 0), 0) / items.length) * 10) / 10 : 0,
  }))
  const topTen = items.slice(0, 10)
  const breakdownView = (
    <>
      {detail}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame
          title="Thành phần điểm của 10 xã, phường dẫn đầu"
          subtitle="Mỗi đoạn là điểm của một tiêu chí"
          columns={['Xã, phường', 'Hạng', 'Điểm', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]}
          rows={topTen.map((item) => [item.commune_name, item.rank, formatDecimal(Math.round(item.score * 10) / 10), ...CRITERION_ORDER.map((key) => formatDecimal(Math.round((item.criteria.find((entry) => entry.criterion === key)?.contribution ?? 0) * 10) / 10))])}
        >
          <CriteriaContribution items={topTen} />
        </ChartFrame>
        <ChartFrame title="Đóng góp trung bình của từng tiêu chí" subtitle={`Điểm trung bình mỗi tiêu chí, ${items.length} xã, phường dẫn đầu`} columns={['Tiêu chí', 'Điểm đóng góp']} rows={contributionTotals.map((item) => [item.label, formatDecimal(item.value)])}>
          <BarList ariaLabel="Đóng góp trung bình của từng tiêu chí" data={contributionTotals} unit="điểm" />
        </ChartFrame>
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <ChartFrame
          className="lg:col-span-3"
          title="Hồ sơ tiêu chí của 10 xã dẫn đầu"
          subtitle="Mỗi đường là một xã, phường, đi qua điểm 0–100 của năm tiêu chí"
          columns={['Xã, phường', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]}
          rows={topTen.map((item) => [item.commune_name, ...CRITERION_ORDER.map((key) => formatInteger(item.criteria.find((entry) => entry.criterion === key)?.scaled ?? 0))])}
        >
          <ParallelChart
            ariaLabel="Biểu đồ tọa độ song song điểm tiêu chí của 10 xã dẫn đầu"
            dimensions={CRITERION_ORDER.map((key) => ({ name: CRITERION_SHORT[key] }))}
            series={topTen.map((item, index) => ({ name: item.commune_name, color: TOP_COLORS[index % TOP_COLORS.length], rows: [CRITERION_ORDER.map((key) => Math.round(item.criteria.find((entry) => entry.criterion === key)?.scaled ?? 0))] }))}
          />
        </ChartFrame>
        <ChartFrame
          className="lg:col-span-2"
          title="Ba xã dẫn đầu"
          subtitle="Điểm 0–100 của từng tiêu chí"
          columns={['Xã, phường', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]}
          rows={items.slice(0, 3).map((item) => [item.commune_name, ...CRITERION_ORDER.map((key) => formatInteger(item.criteria.find((entry) => entry.criterion === key)?.scaled ?? 0))])}
        >
          <MultiRadar ariaLabel="Biểu đồ radar ba xã dẫn đầu" indicators={CRITERION_ORDER.map((key) => CRITERION_SHORT[key])} series={items.slice(0, 3).map((item, index) => ({ name: item.commune_name, color: TOP_COLORS[index], values: CRITERION_ORDER.map((key) => item.criteria.find((entry) => entry.criterion === key)?.scaled ?? 0) }))} />
        </ChartFrame>
      </div>
      <section aria-label="Xã, phường điểm cao nhất" className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink-900">Xã, phường điểm cao nhất</h2>
            <p className="text-xs text-ink-500">Nhấn tên để mở trên bản đồ.</p>
          </div>
          <label className="flex min-w-56 flex-col gap-1 text-xs font-medium text-ink-600">
            Xem phân rã điểm của
            <select value={commune ?? ''} onChange={(event) => setCommune(event.target.value || null)} className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900">
              <option value="">Chọn xã, phường...</option>
              {allItems.map((item) => (
                <option key={item.commune_code} value={item.commune_code}>
                  {item.rank}. {item.commune_name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <TopCommunesTable items={allItems.slice(0, 15)} />
      </section>
    </>
  )

  const baseRank = new Map((baseline.data?.items ?? []).map((item) => [item.commune_code, item.rank]))
  const scenarioView = (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <section aria-label="Trọng số" className="flex flex-col gap-5 self-start rounded-xl border border-ink-100 bg-white p-5 shadow-card">
        <div className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-ink-900">Trọng số tiêu chí</h2>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                aria-pressed={activePreset === preset.name}
                onClick={() => setWeights(preset.weights)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  activePreset === preset.name ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-200'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {CRITERION_ORDER.map((key) => (
            <div key={key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <label htmlFor={`weight-${key}`} className="flex items-center gap-2 font-medium text-ink-800">
                  <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: CRITERION_COLORS[key] }} />
                  {CRITERION_LABELS[key]}
                </label>
                <span className="tabular-nums text-ink-600">{share(key)}%</span>
              </div>
              <input
                id={`weight-${key}`}
                type="range"
                min={0}
                max={50}
                step={1}
                value={weights[key]}
                onChange={(event) => setWeights((current) => ({ ...current, [key]: Number(event.target.value) }))}
                className="accent-brand-600"
              />
            </div>
          ))}
          <p className="text-xs text-ink-500">
            Tổng trọng số: <strong data-testid="weight-total">{weightSum > 0 ? '100%' : '0%'}</strong>
          </p>
        </div>
        <details className="group rounded-lg bg-ink-50 px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-ink-800">Giả định</summary>
          <div className="mt-3 flex flex-col gap-3">
            {(Object.keys(SCENARIO_RANGES) as (keyof typeof SCENARIO_RANGES)[]).map((key) => (
              <div key={key} className="flex flex-col gap-1">
                <label htmlFor={`scenario-${key}`} className="flex justify-between text-xs text-ink-700">
                  {ASSUMPTION_LABELS[key].label}
                  <span className="tabular-nums">
                    {key === 'r' ? `${Math.round(scenario.r * 100)}%` : `${scenario[key].toLocaleString('vi-VN')} ${ASSUMPTION_LABELS[key].unit}`}
                  </span>
                </label>
                <input
                  id={`scenario-${key}`}
                  type="range"
                  {...SCENARIO_RANGES[key]}
                  value={scenario[key]}
                  onChange={(event) => setScenario((current) => ({ ...current, [key]: Number(event.target.value) }))}
                  className="accent-brand-600"
                />
              </div>
            ))}
            <div className="flex flex-col gap-1">
              <label className="flex items-center gap-2 text-xs text-ink-700">
                <input
                  type="checkbox"
                  checked={scenario.k === null}
                  onChange={(event) => setScenario((current) => ({ ...current, k: event.target.checked ? null : MANUAL_K }))}
                  className="accent-brand-600"
                />
                Tự động: đo độ quanh co từ tuyến đường WeMap
              </label>
              {scenario.k === null ? (
                <p className="text-xs text-ink-500">Hệ số đường vòng đo từ các tuyến đường thực tế của Đồng Nai.</p>
              ) : (
                <>
                  <label htmlFor="scenario-k" className="flex justify-between text-xs text-ink-700">
                    {ASSUMPTION_LABELS.k.label}
                    <span className="tabular-nums">{`${scenario.k.toLocaleString('vi-VN')} ${ASSUMPTION_LABELS.k.unit}`}</span>
                  </label>
                  <input
                    id="scenario-k"
                    type="range"
                    {...K_RANGE}
                    value={scenario.k}
                    onChange={(event) => setScenario((current) => ({ ...current, k: Number(event.target.value) }))}
                    className="accent-brand-600"
                  />
                </>
              )}
            </div>
          </div>
        </details>
        <button type="button" onClick={reset} className="self-start rounded-md border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
          Đặt lại
        </button>
      </section>
      <div className="flex min-w-0 flex-col gap-6">
      {baseline.data && items.length > 0 && (
        <ChartFrame
          title="Thay đổi thứ hạng"
          subtitle="Hạng của 10 xã, phường dẫn đầu: mặc định (trái) và lựa chọn hiện tại (phải). Xanh là lên hạng, cam là xuống"
          columns={['Xã, phường', 'Hạng mặc định', 'Hạng hiện tại']}
          rows={items.slice(0, 10).map((item) => [item.commune_name, baseRank.get(item.commune_code) ?? '—', item.rank])}
        >
          <SlopeChart ariaLabel="Biểu đồ dốc thay đổi thứ hạng" leftName="Mặc định" rightName="Hiện tại" inverse height={380} items={items.slice(0, 10).filter((item) => baseRank.has(item.commune_code)).map((item) => ({ label: item.commune_name, left: baseRank.get(item.commune_code) ?? 0, right: item.rank }))} />
        </ChartFrame>
      )}
      <section aria-label="So sánh hạng"className="flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-5 shadow-card" aria-busy={scores.loading || undefined}>
        <div>
          <h2 className="text-base font-semibold text-ink-900">So sánh hạng</h2>
          <p className="text-xs text-ink-500">Xếp hạng theo lựa chọn hiện tại, so với mặc định (Cân bằng).</p>
        </div>
        <ol className="flex flex-col">
          {items.map((item) => {
            const before = baseRank.get(item.commune_code)
            const delta = before === undefined ? null : before - item.rank
            return (
              <li key={item.commune_code} className="grid grid-cols-[2rem_minmax(0,1fr)_3rem_4.5rem] items-center gap-3 border-b border-ink-100 px-2 py-2 text-sm last:border-0">
                <span className="text-right text-xs tabular-nums text-ink-500">{item.rank}</span>
                <span className="truncate font-medium text-ink-900">{item.commune_name}</span>
                <span className="text-right font-semibold tabular-nums text-ink-900">{Math.round(item.score)}</span>
                <span className={`text-right text-xs tabular-nums ${delta === null || delta === 0 ? 'text-ink-500' : delta > 0 ? 'text-accent-700' : 'text-warning-700'}`}>
                  {delta === null ? '—' : delta === 0 ? 'giữ hạng' : delta > 0 ? `lên ${delta}` : `xuống ${-delta}`}
                </span>
              </li>
            )
          })}
        </ol>
      </section>
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-ink-900">Chấm điểm vị trí nhà ở công nhân · {FOCUS_NAME}</h1>
          <p className="mt-1 text-sm text-ink-600">Phần mở rộng: xếp hạng xã, phường để xây nhà ở cho công nhân</p>
        </div>
        <Link to="/extension/housing" className="rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
          Xem phân tích nhu cầu
        </Link>
      </header>
      <div className="-mb-1 flex flex-wrap items-center justify-between gap-3">
        <ViewSwitcher views={VIEWS} value={view} onChange={setView} />
        {view !== 'scenario' && (
          <p className="mb-5 text-xs text-ink-500">
            Trọng số: {activePreset ?? 'Tùy chỉnh'} ·{' '}
            <button type="button" onClick={() => setView('scenario')} className="font-medium text-brand-600 hover:underline">
              Đổi trọng số
            </button>
          </p>
        )}
      </div>

      {scores.error && (
        <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: scores.reload }}>
          Không tính được điểm: {scores.error}
        </StatusPanel>
      )}
      {scores.loading && !scores.data && <StatusPanel compact>Đang tính điểm...</StatusPanel>}
      {scores.data && items.length === 0 && <StatusPanel compact>Chưa có dữ liệu để chấm điểm.</StatusPanel>}

      {view === 'ranking' && rankingView}
      {view === 'breakdown' && items.length > 0 && breakdownView}
      {view === 'scenario' && scenarioView}
      <p className="text-xs text-ink-500">Điểm sàng lọc sơ bộ, không phải thẩm định đầu tư.</p>
    </div>
  )
}

function RankingList({ items, commune, busy, onSelect }: { items: ScoredCommune[]; commune: string | null; busy: boolean; onSelect: (code: string) => void }) {
  return (
    <section aria-label="Xếp hạng" className="self-start rounded-xl border border-ink-100 bg-white p-5 shadow-card" aria-busy={busy || undefined}>
      <h2 className="mb-3 text-base font-semibold text-ink-900">Xếp hạng</h2>
      <ol className="flex flex-col">
        {items.map((item) => (
          <li key={item.commune_code}>
            <button
              type="button"
              onClick={() => onSelect(item.commune_code)}
              aria-current={commune === item.commune_code ? 'true' : undefined}
              className={`grid w-full grid-cols-[2rem_minmax(0,1fr)_minmax(3rem,5rem)_2.5rem] items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-brand-50 ${commune === item.commune_code ? 'bg-brand-50' : ''}`}
            >
              <span className="text-right text-xs tabular-nums text-ink-500">{item.rank}</span>
              <span className="block truncate font-medium text-ink-900">{item.commune_name}</span>
              <span className="h-1.5 rounded-full bg-ink-100" aria-hidden="true">
                <span className="block h-1.5 rounded-full bg-brand-500" style={{ width: `${item.score}%` }} />
              </span>
              <span className="text-right font-semibold tabular-nums text-ink-900">{Math.round(item.score)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  return (
    <span
      role="img"
      aria-label={`Điểm ${Math.round(score)} trên 100`}
      className="grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size, background: `conic-gradient(#1565c0 ${score * 3.6}deg, #e8edf5 0deg)` }}
    >
      <span className="grid place-items-center rounded-full bg-white text-lg font-semibold text-ink-900" style={{ width: size - 12, height: size - 12 }}>
        {Math.round(score)}
      </span>
    </span>
  )
}

function CommuneDetail({
  item,
  total,
  sensitivity,
  onClose,
}: {
  item: ScoredCommune
  total: number
  sensitivity: SensitivityResponse | null
  onClose: () => void
}) {
  const weakness = weaknessText(item)
  const stable = sensitivity ? sensitivity.rows.every((row) => row.points.every((point) => point.in_top)) : null
  const inTop = sensitivity ? sensitivity.baseline_rank <= sensitivity.top_n : null
  return (
    <section aria-label="Chi tiết xã" className="flex flex-col gap-4 rounded-xl border border-brand-500 bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <ScoreRing score={item.score} size={72} />
          <div>
            <p className="text-xs text-ink-500">
              {FOCUS_NAME} · hạng {item.rank}/{formatInteger(total)}
            </p>
            <h2 className="text-xl font-semibold text-ink-900">{item.commune_name}</h2>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            to={`/map?commune=${item.commune_code}`}
            className="rounded-md border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
          >
            Xem trên bản đồ
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
          >
            Đóng
          </button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink-900">Điểm mạnh, điểm yếu</h3>
          <p className="text-sm text-ink-800">Điểm cao nhờ: {strengthText(item, 3).toLowerCase()}.</p>
          {weakness && <p className="text-sm text-ink-600">{weakness}.</p>}
          <CriteriaRadar criteria={item.criteria} height={240} />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink-900">Độ nhạy khi đổi trọng số ±10 điểm</h3>
          {sensitivity && inTop !== null && (
            <p className={`text-sm font-medium ${stable ? 'text-accent-700' : 'text-warning-700'}`}>
              {!inTop
                ? `Hiện chưa vào top ${sensitivity.top_n}.`
                : stable
                  ? `Ổn định: vẫn trong top ${sensitivity.top_n} với mọi thay đổi.`
                  : `Nhạy: có thể rời top ${sensitivity.top_n} khi đổi trọng số.`}
            </p>
          )}
          {sensitivity ? <TornadoChart rows={sensitivity.rows} /> : <p className="text-sm text-ink-500">Đang tính độ nhạy...</p>}
        </div>
      </div>
    </section>
  )
}
