import { useEffect, useMemo, useState } from 'react'

import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import BufferLayer from '../components/map/BufferLayer'
import CommuneValueMap from '../components/map/CommuneValueMap'
import MapClickPicker from '../components/map/MapClickPicker'
import DataTable, { type Column } from '../components/tables/DataTable'
import { useAsync } from '../hooks/useAsync'
import { fetchPoiGeoJson } from '../services/marketService'
import { fetchParks } from '../services/parkService'
import { runBuffer, runDensity, runMarketGap } from '../services/platformService'
import type { BufferCenter, BufferResponse, DensityResponse, MarketGapResponse, MarketGapRow } from '../types/platform'
import { INDUSTRIES, POI_GROUPS } from '../types/market'
import { FOCUS_PROVINCE } from '../utils/focus'
import { formatDecimal, formatInteger } from '../utils/format'
import { INDUSTRY_LABELS, POI_GROUP_LABELS } from '../utils/labels'

type Tool = 'buffer' | 'density' | 'gap'
const TOOLS: { key: Tool; label: string }[] = [
  { key: 'buffer', label: 'Vùng đệm' },
  { key: 'density', label: 'Mật độ' },
  { key: 'gap', label: 'Khoảng trống thị trường' },
]
const RADII = [1, 3, 5, 10] as const

function Button({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-md px-3 py-1.5 text-sm font-medium ${active ? 'bg-brand-600 text-white' : 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50'}`}
    >
      {children}
    </button>
  )
}

function BufferTool() {
  const parks = useAsync(() => fetchParks(FOCUS_PROVINCE), [])
  const [radius, setRadius] = useState<number>(3)
  const [center, setCenter] = useState<BufferCenter | null>(null)
  const [picking, setPicking] = useState(false)
  const [result, setResult] = useState<BufferResponse | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!center) return
    let current = true
    setState('loading')
    runBuffer(center, radius)
      .then((response) => {
        if (current) {
          setResult(response)
          setState('idle')
          setError(null)
        }
      })
      .catch((failure: unknown) => {
        if (current) {
          setState('error')
          setError(failure instanceof Error ? failure.message : 'Lỗi không xác định')
        }
      })
    return () => {
      current = false
    }
  }, [center, radius])

  const communeColumns: Column<BufferResponse['communes'][number]>[] = [
    { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'share', header: 'Tỷ lệ diện tích trong vùng đệm', value: (row) => row.area_share, align: 'right', render: (row) => `${formatDecimal(row.area_share * 100)}%` },
    { key: 'pop', header: 'Dân số trong vùng (≈)', value: (row) => row.estimated_population, align: 'right', render: (row) => formatInteger(row.estimated_population) },
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
      <section aria-label="Thiết lập vùng đệm" className="flex flex-col gap-4 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink-900">Tâm vùng đệm</h2>
          <Button active={picking} onClick={() => setPicking((value) => !value)}>
            {picking ? 'Bấm lên bản đồ để chọn' : 'Chọn điểm trên bản đồ'}
          </Button>
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
            Hoặc chọn khu công nghiệp
            <select
              value={center && 'park_code' in center ? center.park_code : ''}
              onChange={(event) => event.target.value && setCenter({ park_code: event.target.value })}
              className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900"
            >
              <option value="">Chọn...</option>
              {(parks.data?.items ?? []).map((park) => (
                <option key={park.park_code} value={park.park_code}>
                  {park.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div role="radiogroup" aria-label="Bán kính" className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink-900">Bán kính</h2>
          <div className="flex gap-2">
            {RADII.map((value) => (
              <Button key={value} active={radius === value} onClick={() => setRadius(value)}>
                {value} km
              </Button>
            ))}
          </div>
        </div>
        {state === 'loading' && <p className="text-sm text-ink-500">Đang tính...</p>}
        {state === 'error' && <p className="text-sm text-red-600">{error}</p>}
        {!center && <p className="text-xs text-ink-500">Chọn tâm vùng đệm để bắt đầu. Tâm phải nằm trong tỉnh Đồng Nai.</p>}
      </section>
      <div className="flex flex-col gap-4">
        <CommuneValueMap colors={{}} compact height="h-[28rem]" showLegend={false}>
          <MapClickPicker
            enabled={picking}
            onPick={(point) => {
              setCenter({ point })
              setPicking(false)
            }}
          />
          {result && <BufferLayer polygon={result.polygon} center={result.center} pois={result.pois} companies={result.companies} />}
        </CommuneValueMap>
        {result && (
          <section aria-label="Kết quả vùng đệm" className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Kết quả trong bán kính {result.radius_km} km</h2>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <dt className="text-xs text-ink-500">Dân số (≈)</dt>
                <dd className="text-xl font-semibold tabular-nums">{result.estimated_population === null ? '—' : `≈${formatInteger(result.estimated_population)}`}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Điểm quan tâm</dt>
                <dd className="text-xl font-semibold tabular-nums">{formatInteger(result.poi_total)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Doanh nghiệp</dt>
                <dd className="text-xl font-semibold tabular-nums">{formatInteger(result.company_total)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Xã, phường giao cắt</dt>
                <dd className="text-xl font-semibold tabular-nums">{formatInteger(result.communes.length)}</dd>
              </div>
            </dl>
            <div className="grid gap-3 text-sm md:grid-cols-2">
              <div>
                <h3 className="mb-1 font-medium text-ink-900">Theo nhóm điểm quan tâm</h3>
                <ul>{Object.entries(result.poi_groups).sort((a, b) => b[1] - a[1]).map(([code, count]) => <li key={code} className="flex justify-between border-b border-ink-100 py-1"><span>{POI_GROUP_LABELS[code]}</span><span className="tabular-nums">{formatInteger(count)}</span></li>)}</ul>
              </div>
              <div>
                <h3 className="mb-1 font-medium text-ink-900">Theo ngành doanh nghiệp</h3>
                <ul>{Object.entries(result.company_industries).sort((a, b) => b[1] - a[1]).map(([code, count]) => <li key={code} className="flex justify-between border-b border-ink-100 py-1"><span>{INDUSTRY_LABELS[code]}</span><span className="tabular-nums">{formatInteger(count)}</span></li>)}</ul>
              </div>
            </div>
            <DataTable title="Xã, phường trong vùng đệm" columns={communeColumns} rows={result.communes} rowKey={(row) => row.commune_code} fileName="vung-dem-xa-phuong.csv" searchable={false} />
            <div className="rounded-lg bg-ink-50 p-3 text-xs text-ink-600">
              <p className="font-medium text-ink-800">Phương pháp và giới hạn</p>
              <p>Tâm: {result.center.lat.toFixed(5)}, {result.center.lng.toFixed(5)}. Bán kính {result.radius_km} km, tính theo khoảng cách đường thẳng.</p>
              <p>Bản đồ chỉ vẽ tối đa 1.000 điểm quan tâm và 1.000 doanh nghiệp gần tâm nhất; các số liệu và bảng vẫn tính đủ tất cả.</p>
              <p>Dân số phân bổ theo diện tích: giả định người dân phân bố đều trong từng xã, phường nên chỉ là ước tính (≈).</p>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

function DensityTool() {
  const [metric, setMetric] = useState<'population' | 'poi' | 'business'>('population')
  const [group, setGroup] = useState('')
  const [industry, setIndustry] = useState('')
  const result = useAsync(
    () => runDensity(metric, metric === 'poi' && group ? group : undefined, metric === 'business' && industry ? industry : undefined),
    [metric, group, industry],
  )
  const values = useMemo(() => Object.fromEntries((result.data?.rows ?? []).map((row) => [row.commune_code, row.value])), [result.data])
  const unitLabel: Record<DensityResponse['unit'], string> = { 'people/km2': 'người/km²', 'points/km2': 'điểm/km²', 'companies/km2': 'doanh nghiệp/km²' }
  const columns: Column<DensityResponse['rows'][number]>[] = [
    { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'value', header: 'Mật độ', value: (row) => row.value, align: 'right', render: (row) => formatDecimal(row.value) },
    { key: 'count', header: metric === 'population' ? 'Dân số (≈)' : 'Số lượng', value: (row) => row.count, align: 'right', render: (row) => formatInteger(row.count) },
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-ink-100 bg-white p-3 shadow-card">
        <div role="radiogroup" aria-label="Chỉ số mật độ" className="flex gap-2">
          {(
            [
              ['population', 'Dân số'],
              ['poi', 'Điểm quan tâm'],
              ['business', 'Doanh nghiệp'],
            ] as const
          ).map(([key, label]) => (
            <Button key={key} active={metric === key} onClick={() => setMetric(key)}>
              {label}
            </Button>
          ))}
        </div>
        {metric === 'poi' && (
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
            Nhóm
            <select value={group} onChange={(event) => setGroup(event.target.value)} className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm font-normal">
              <option value="">Tất cả</option>
              {POI_GROUPS.map((code) => (
                <option key={code} value={code}>{POI_GROUP_LABELS[code]}</option>
              ))}
            </select>
          </label>
        )}
        {metric === 'business' && (
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
            Ngành
            <select value={industry} onChange={(event) => setIndustry(event.target.value)} className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm font-normal">
              <option value="">Tất cả</option>
              {INDUSTRIES.map((code) => (
                <option key={code} value={code}>{INDUSTRY_LABELS[code]}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {result.loading && !result.data ? (
        <StatusPanel compact>Đang tính mật độ...</StatusPanel>
      ) : result.error || !result.data ? (
        <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: result.reload }}>
          Không tính được mật độ: {result.error}
        </StatusPanel>
      ) : (
        <>
          <CommuneValueMap values={values} legendTitle={`Mật độ (${unitLabel[result.data.unit]})`} ramp="orange" compact height="h-[26rem]" formatValue={(value) => formatDecimal(value)} />
          <p className="text-xs text-ink-500">Giá trị chia theo diện tích từng xã, phường. Dân số là ước tính nên mọi con số đều là ≈.</p>
          <DataTable title="Mật độ theo xã, phường" columns={columns} rows={result.data.rows} rowKey={(row) => row.commune_code} fileName="mat-do-xa-phuong.csv" />
        </>
      )}
    </div>
  )
}

function GapTool() {
  const pois = useAsync(fetchPoiGeoJson, [])
  const subtypes = useMemo(() => {
    const counts = new Map<string, number>()
    pois.data?.features.forEach((feature) => counts.set(feature.properties.subtype, (counts.get(feature.properties.subtype) ?? 0) + 1))
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24)
  }, [pois.data])
  const [targets, setTargets] = useState<string[]>([])
  const [weights, setWeights] = useState({ population: 40, accessibility: 30, competition: 30 })
  const [result, setResult] = useState<MarketGapResponse | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const total = weights.population + weights.accessibility + weights.competition

  async function run() {
    if (targets.length === 0 || total === 0) return
    const population = Math.round((weights.population / total) * 100) / 100
    const accessibility = Math.round((weights.accessibility / total) * 100) / 100
    const competition = Math.round((1 - population - accessibility) * 100) / 100
    setState('loading')
    try {
      setResult(await runMarketGap(targets, { population, accessibility, competition }))
      setState('idle')
      setError(null)
    } catch (failure) {
      setState('error')
      setError(failure instanceof Error ? failure.message : 'Lỗi không xác định')
    }
  }

  const values = useMemo(() => Object.fromEntries((result?.rows ?? []).map((row) => [row.commune_code, row.score])), [result])
  const columns: Column<MarketGapRow>[] = [
    { key: 'rank', header: 'Hạng', value: (row) => row.rank, align: 'right' },
    { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'score', header: 'Điểm', value: (row) => row.score, align: 'right', render: (row) => formatDecimal(row.score) },
    { key: 'density', header: 'Mật độ (≈)', value: (row) => row.population_density, align: 'right', render: (row) => formatInteger(row.population_density) },
    { key: 'road', header: 'Đường (km/km²)', value: (row) => row.road_km_per_km2, align: 'right', render: (row) => formatDecimal(row.road_km_per_km2) },
    { key: 'existing', header: 'Điểm hiện có', value: (row) => row.existing, align: 'right' },
    { key: 'per10k', header: 'Hiện có/10.000 dân', value: (row) => row.existing_per_10k, align: 'right', render: (row) => formatDecimal(row.existing_per_10k) },
  ]
  const sliders = [
    ['population', 'Dân số (mật độ)'],
    ['accessibility', 'Khả năng tiếp cận (đường)'],
    ['competition', 'Cạnh tranh thấp'],
  ] as const

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
      <section aria-label="Thiết lập khoảng trống thị trường" className="flex flex-col gap-4 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
        <fieldset className="flex max-h-64 flex-col gap-1 overflow-y-auto text-sm">
          <legend className="mb-1 text-sm font-semibold text-ink-900">Loại điểm cần mở</legend>
          {pois.loading && <p className="text-xs text-ink-500">Đang tải danh sách...</p>}
          {subtypes.map(([code, count]) => (
            <label key={code} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={targets.includes(code)} onChange={() => setTargets((previous) => (previous.includes(code) ? previous.filter((item) => item !== code) : [...previous, code]))} className="accent-brand-600" />
              <span className="flex-1">{code.replace(/_/g, ' ')}</span>
              <span className="text-xs text-ink-500">{formatInteger(count)}</span>
            </label>
          ))}
        </fieldset>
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
      </section>
      <div className="flex flex-col gap-4">
        {result ? (
          <>
            <CommuneValueMap values={values} legendTitle="Điểm khoảng trống" ramp="teal" compact height="h-[26rem]" formatValue={(value) => formatDecimal(value)} />
            <DataTable title="Xếp hạng xã, phường" columns={columns} rows={result.rows} rowKey={(row) => row.commune_code} fileName="khoang-trong-thi-truong.csv" />
            <div className="rounded-lg bg-ink-50 p-3 text-xs text-ink-600">
              <p className="font-medium text-ink-800">Cách tính</p>
              <p>{result.method}</p>
              <p className="mt-1 font-medium text-ink-800">Điểm sàng lọc sơ bộ, không phải dự báo doanh thu.</p>
            </div>
          </>
        ) : (
          <StatusPanel compact>Chọn loại điểm và bấm “Tính khoảng trống” để xem xếp hạng.</StatusPanel>
        )}
      </div>
    </div>
  )
}

export default function SpatialPage() {
  const [tool, setTool] = useState<Tool>('buffer')
  return (
    <div>
      <PageHeader title="Phân tích không gian" subtitle="Vùng đệm, mật độ và khoảng trống thị trường trên bản đồ Đồng Nai" />
      <div role="tablist" aria-label="Công cụ" className="mb-4 flex flex-wrap gap-2">
        {TOOLS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tool === item.key}
            onClick={() => setTool(item.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${tool === item.key ? 'bg-brand-600 text-white' : 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tool === 'buffer' && <BufferTool />}
        {tool === 'density' && <DensityTool />}
        {tool === 'gap' && <GapTool />}
      </div>
    </div>
  )
}
