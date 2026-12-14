import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import CriteriaRadar from '../components/charts/CriteriaRadar'
import TornadoChart from '../components/charts/TornadoChart'
import { CRITERION_COLORS } from '../components/charts/theme'
import ProvinceSelect from '../components/common/ProvinceSelect'
import StatusPanel from '../components/common/StatusPanel'
import { useAsync } from '../hooks/useAsync'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useProvinceOptions } from '../hooks/useProvinceOptions'
import { fetchScores, fetchSensitivity } from '../services/scoringService'
import type { CriterionKey, ScoredCommune, ScoreRequest, SensitivityResponse } from '../types/scoring'
import { formatInteger } from '../utils/format'
import { ASSUMPTION_LABELS, CRITERION_LABELS, CRITERION_ORDER } from '../utils/labels'
import { strengthText, weaknessText } from '../utils/scoringText'

type Weights = Record<CriterionKey, number>
type Scenario = { r: number; T: number; k: number | null; persons_per_unit: number }
type SliderKey = 'r' | 'T' | 'persons_per_unit' | 'k'

const PRESETS: { name: string; weights: Weights }[] = [
  { name: 'Cân bằng', weights: { allocated_gap: 30, access: 15, labour_pool: 20, rent: 10, competition: 15, confidence: 10 } },
  { name: 'Ưu tiên nhu cầu', weights: { allocated_gap: 45, access: 20, labour_pool: 15, rent: 5, competition: 10, confidence: 5 } },
  { name: 'Ưu tiên giá thuê', weights: { allocated_gap: 20, access: 15, labour_pool: 10, rent: 35, competition: 10, confidence: 10 } },
  { name: 'Ít cạnh tranh', weights: { allocated_gap: 25, access: 15, labour_pool: 10, rent: 5, competition: 35, confidence: 10 } },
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

export default function ScoringPage() {
  const [weights, setWeights] = useState<Weights>(PRESETS[0].weights)
  const [scenario, setScenario] = useState<Scenario>(DEFAULT_SCENARIO)
  const [province, setProvince] = useState('')
  const [commune, setCommune] = useState<string | null>(null)
  const { options, names } = useProvinceOptions()

  const request = useDebouncedValue<ScoreRequest>(
    { weights, scenario, top_n: LIST_SIZE, province: province || undefined, commune: commune ?? undefined },
    300,
  )
  const requestKey = JSON.stringify(request)
  const scores = useAsync(() => fetchScores(request), [requestKey])
  const sensitivity = useAsync(
    () => (commune ? fetchSensitivity({ ...request, top_n: 10, commune }) : Promise.resolve(null)),
    [requestKey, commune],
  )

  const weightSum = useMemo(() => CRITERION_ORDER.reduce((sum, key) => sum + weights[key], 0), [weights])
  const share = (key: CriterionKey) => (weightSum > 0 ? Math.round((weights[key] / weightSum) * 100) : 0)
  const activePreset = PRESETS.find((preset) => CRITERION_ORDER.every((key) => preset.weights[key] === weights[key]))?.name
  const items = scores.data?.items ?? []
  const selected = commune ? (scores.data?.selected ?? items.find((item) => item.commune_code === commune) ?? null) : null

  const reset = () => {
    setWeights(PRESETS[0].weights)
    setScenario(DEFAULT_SCENARIO)
    setProvince('')
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">Chấm điểm xã, phường</h1>
          <p className="mt-1 text-sm text-ink-600">Nơi nào phù hợp nhất để xây nhà ở cho công nhân?</p>
        </div>
        <ProvinceSelect
          value={province}
          options={options}
          allLabel="Cả nước"
          onChange={(code) => {
            setProvince(code)
            setCommune(null)
          }}
        />
      </header>

      {scores.error && (
        <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: scores.reload }}>
          Không tính được điểm: {scores.error}
        </StatusPanel>
      )}
      {scores.loading && !scores.data && <StatusPanel compact>Đang tính điểm...</StatusPanel>}

      {scores.data && items.length === 0 && <StatusPanel compact>Chưa có dữ liệu để chấm điểm.</StatusPanel>}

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
                  Hạng {item.rank} cả nước · {names.get(item.province_code)}
                </span>
                <span className="block truncate text-lg font-semibold text-ink-900">{item.commune_name}</span>
                <span className="block text-sm text-ink-600">{strengthText(item)}</span>
              </span>
            </button>
          ))}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <section aria-label="Trọng số" className="flex flex-col gap-5 self-start rounded-xl border border-ink-100 bg-white p-5 shadow-card">
          <div className="flex flex-col gap-2">
            <h2 className="text-base font-semibold text-ink-900">Bạn ưu tiên điều gì?</h2>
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
                  <p className="text-xs text-ink-500">Hệ số đường vòng đo riêng cho từng tỉnh (mức C).</p>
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
          <button
            type="button"
            onClick={reset}
            className="self-start rounded-md border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
          >
            Đặt lại
          </button>
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          {commune && selected && (
            <CommuneDetail
              item={selected}
              provinceName={names.get(selected.province_code) ?? ''}
              total={scores.data?.total ?? 0}
              sensitivity={sensitivity.data}
              onClose={() => setCommune(null)}
            />
          )}
          {items.length > 0 && (
            <section aria-label="Xếp hạng" className="rounded-xl border border-ink-100 bg-white p-5 shadow-card" aria-busy={scores.loading || undefined}>
              <h2 className="mb-3 text-base font-semibold text-ink-900">Xếp hạng</h2>
              <ol className="flex flex-col">
                {items.map((item) => (
                  <li key={item.commune_code}>
                    <button
                      type="button"
                      onClick={() => setCommune(item.commune_code)}
                      aria-current={commune === item.commune_code ? 'true' : undefined}
                      className={`grid w-full grid-cols-[2rem_minmax(0,1fr)_minmax(4rem,8rem)_2.5rem] items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-brand-50 ${
                        commune === item.commune_code ? 'bg-brand-50' : ''
                      }`}
                    >
                      <span className="text-right text-xs tabular-nums text-ink-500">{item.rank}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink-900">{item.commune_name}</span>
                        <span className="block truncate text-xs text-ink-500">{names.get(item.province_code)}</span>
                      </span>
                      <span className="h-1.5 rounded-full bg-ink-100" aria-hidden="true">
                        <span className="block h-1.5 rounded-full bg-brand-500" style={{ width: `${item.score}%` }} />
                      </span>
                      <span className="text-right font-semibold tabular-nums text-ink-900">{Math.round(item.score)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <p className="text-xs text-ink-500">Điểm sàng lọc sơ bộ, không phải thẩm định đầu tư.</p>
        </div>
      </div>
    </div>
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
  provinceName,
  total,
  sensitivity,
  onClose,
}: {
  item: ScoredCommune
  provinceName: string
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
              {provinceName} · hạng {item.rank}/{formatInteger(total)} cả nước
            </p>
            <h2 className="text-xl font-semibold text-ink-900">{item.commune_name}</h2>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            to={`/?province=${item.province_code}&commune=${item.commune_code}&layer=score`}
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
          <h3 className="text-sm font-semibold text-ink-900">Nếu đổi trọng số ±10 điểm</h3>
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
