import { useMemo, type ReactNode } from 'react'

import {
  CategoryBars,
  CriteriaContribution,
  DENSITY_BINS,
  DensityHistogram,
  GapLollipop,
  PARK_SIZE_BINS,
  type ParkBar,
  ParkSizeHistogram,
  ParkSupplyGapChart,
  ScoreHistogram,
  densityCounts,
  parkSizeCounts,
  scoreBinLabels,
} from '../components/charts/AnalyticsCharts'
import ChartFrame from '../components/charts/ChartFrame'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import TopCommunesTable from '../components/tables/TopCommunesTable'
import { useAsync } from '../hooks/useAsync'
import { fetchCommunes } from '../services/communeService'
import { fetchMarketSummary } from '../services/marketService'
import { DEFAULT_DEMAND_PARAMS, fetchDemand, fetchParks } from '../services/parkService'
import { fetchScores } from '../services/scoringService'
import { FOCUS_NAME, FOCUS_PROVINCE } from '../utils/focus'
import { formatDecimal, formatInteger } from '../utils/format'
import { CRITERION_ORDER, CRITERION_SHORT, POI_CATEGORIES, POI_CATEGORY_LABELS, ROAD_CLASS_LABELS, ROAD_CLASS_ORDER } from '../utils/labels'

const TOP_COMMUNES = 10
const TABLE_ROWS = 15
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const approx = (value: number) => `≈${formatInteger(value)}`
const percent = (part: number, whole: number) => (whole > 0 ? `${formatDecimal(Math.round((part / whole) * 1000) / 10)}%` : '0%')

function Pending({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }) {
  if (error) return <p className="text-sm text-danger-600">Không tải được phần này: {error}</p>
  if (loading) return <p className="text-sm text-ink-500">Đang tải...</p>
  return <>{children}</>
}

export default function AnalyticsPage() {
  const summary = useAsync(fetchMarketSummary, [])
  const parks = useAsync(() => fetchParks(FOCUS_PROVINCE), [])
  const communes = useAsync(() => fetchCommunes(FOCUS_PROVINCE), [])
  const demand = useAsync(() => fetchDemand(DEFAULT_DEMAND_PARAMS), [])
  const scores = useAsync(() => fetchScores({ top_n: 400 }), [])

  const parkItems = useMemo(() => parks.data?.items ?? [], [parks.data])
  const communeItems = useMemo(() => communes.data?.items ?? [], [communes.data])
  const scoreItems = useMemo(() => scores.data?.items ?? [], [scores.data])
  const demandData = demand.data

  const parkBars = useMemo<ParkBar[]>(
    () =>
      [...(demandData?.parks ?? [])]
        .sort((a, b) => b.demand - a.demand)
        .slice(0, 12)
        .map((item) => ({ name: item.name, met: Math.min(item.supply, item.demand), gap: item.gap })),
    [demandData],
  )
  const topGap = useMemo(
    () =>
      [...(demandData?.communes ?? [])]
        .sort((a, b) => b.allocated_gap - a.allocated_gap)
        .slice(0, TOP_COMMUNES)
        .filter((item) => item.allocated_gap > 0)
        .map((item) => ({ name: item.commune_name, value: Math.round(item.allocated_gap) })),
    [demandData],
  )
  const poiBars = useMemo(
    () =>
      POI_CATEGORIES.map((category) => ({ name: POI_CATEGORY_LABELS[category], value: summary.data?.poi_counts[category] ?? 0 }))
        .filter((item) => item.value > 0)
        .sort((a, b) => b.value - a.value),
    [summary.data],
  )
  const roadBars = useMemo(
    () => ROAD_CLASS_ORDER.map((item) => ({ name: ROAD_CLASS_LABELS[item], value: Math.round(summary.data?.road_km[item] ?? 0) })).filter((item) => item.value > 0),
    [summary.data],
  )
  const densities = useMemo(
    () => communeItems.map((item) => item.population_density).filter((value): value is number => value !== null && value > 0),
    [communeItems],
  )
  const densityBins = useMemo(() => densityCounts(densities), [densities])
  const parkBins = useMemo(() => parkSizeCounts(parkItems.map((item) => item.area_ha)), [parkItems])
  const topScored = scoreItems.slice(0, TOP_COMMUNES)
  const tableRows = scoreItems.slice(0, TABLE_ROWS)
  const scoreCounts = scores.data?.histogram ?? []

  const parkArea = sum(parkItems.map((item) => item.area_ha))
  const meanScore = scoreItems.length ? sum(scoreItems.map((item) => item.score)) / scoreItems.length : 0
  const maxScore = Math.max(0, ...scoreItems.map((item) => item.score))
  const roadTotal = sum(Object.values(summary.data?.road_km ?? {}))

  const insights = useMemo(() => {
    const lines: string[] = []
    const densest = [...communeItems].filter((item) => item.population_density !== null).sort((a, b) => (b.population_density ?? 0) - (a.population_density ?? 0))[0]
    if (densest) lines.push(`Mật độ dân số cao nhất: ${densest.commune_name} (${approx(densest.population_density ?? 0)} người/km²).`)
    const biggest = [...communeItems].filter((item) => item.population !== null).sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0]
    if (biggest) lines.push(`Đông dân nhất: ${biggest.commune_name} (${approx(biggest.population ?? 0)} người).`)
    if (poiBars[0]) lines.push(`Nhóm điểm quan tâm nhiều nhất: ${poiBars[0].name.toLowerCase()} (${formatInteger(poiBars[0].value)}).`)
    const topPark = [...(demandData?.parks ?? [])].sort((a, b) => b.gap - a.gap)[0]
    if (topPark && topPark.gap > 0) lines.push(`KCN thiếu chỗ ở nhiều nhất: ${topPark.name} (${approx(topPark.gap)} người).`)
    const best = scoreItems[0]
    if (best) lines.push(`Xã, phường điểm cao nhất: ${best.commune_name} (${Math.round(best.score)} điểm).`)
    if (demandData && demandData.status !== 'ok') lines.push(demandData.message ?? 'Chưa đủ dữ liệu để tính nhu cầu chỗ ở.')
    return lines
  }, [communeItems, poiBars, demandData, scoreItems])

  const everyRequest = [summary, parks, communes, demand, scores]
  if (summary.loading && !summary.data) return <StatusPanel compact>Đang tải dữ liệu...</StatusPanel>
  if (summary.error) {
    return (
      <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: () => everyRequest.forEach((request) => request.reload()) }}>
        Không tải được dữ liệu: {summary.error}
      </StatusPanel>
    )
  }

  const totals = summary.data
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-xl border border-ink-100 bg-white px-4 py-3 shadow-card">
        <h1 className="text-xl font-semibold text-ink-900">Phân tích · {FOCUS_NAME}</h1>
        <p className="text-xs text-ink-500">Số liệu tổng hợp từ các lớp bản đồ; số có dấu ≈ là ước tính.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Dân số" value={totals?.population ? approx(totals.population) : '—'} detail={`${formatInteger(totals?.communes)} xã, phường`} />
        <KpiCard label="Công ty" value={formatInteger(totals?.companies)} detail="Theo danh sách dự án và OpenStreetMap" />
        <KpiCard label="Điểm quan tâm" value={formatInteger(totals?.poi_total)} detail={`Đường ${formatInteger(Math.round(roadTotal))} km`} />
        <KpiCard label="Khu công nghiệp" value={formatInteger(parkItems.length)} detail={`${formatInteger(Math.round(parkArea))} ha`} />
        <KpiCard label="Lao động KCN" value={demandData?.workers_total ? approx(demandData.workers_total) : '—'} detail="Số công nhân đoàn viên, cận dưới" />
        <KpiCard label="Cần chỗ thuê" value={demandData ? approx(demandData.total_demand) : '—'} detail={demandData ? `Đã đáp ứng ${percent(demandData.total_supply, demandData.total_demand)}` : undefined} />
        <KpiCard label="Còn thiếu" value={demandData ? approx(demandData.total_gap) : '—'} detail="người cần thuê chưa có chỗ" />
        <KpiCard label="Điểm xã trung bình" value={formatDecimal(Math.round(meanScore * 10) / 10)} detail={`Cao nhất ${Math.round(maxScore)}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section aria-label="Điểm nổi bật" className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-4">
          <h2 className="text-base font-semibold text-ink-900">Điểm nổi bật</h2>
          {insights.length > 0 ? (
            <ul className="flex flex-col gap-2.5 text-sm text-ink-700">
              {insights.map((line) => (
                <li key={line} className="border-l-2 border-brand-500 pl-3">
                  {line}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-500">Đang tổng hợp...</p>
          )}
        </section>
        <ChartFrame
          className="lg:col-span-8"
          title="Chỗ ở cho công nhân theo khu công nghiệp"
          subtitle="12 KCN có nhu cầu lớn nhất. Số ước tính."
          columns={['Khu công nghiệp', 'Đã có chỗ ở', 'Còn thiếu']}
          rows={parkBars.map((item) => [item.name, approx(item.met), approx(item.gap)])}
        >
          <Pending loading={demand.loading && !demand.data} error={demand.error}>
            {parkBars.length > 0 ? <ParkSupplyGapChart items={parkBars} /> : <p className="text-sm text-ink-600">Chưa có khu công nghiệp nào trong dữ liệu.</p>}
          </Pending>
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame
          title="Xã, phường thiếu chỗ ở nhiều nhất"
          subtitle="Người cần thuê nhà, phân bổ theo khoảng cách tới KCN. Số ước tính."
          columns={['Xã, phường', 'Thiếu (người)']}
          rows={topGap.map((item) => [item.name, approx(item.value)])}
        >
          <Pending loading={demand.loading && !demand.data} error={demand.error}>
            {topGap.length > 0 ? <GapLollipop items={topGap} /> : <p className="text-sm text-ink-600">Không có xã nào thiếu chỗ ở.</p>}
          </Pending>
        </ChartFrame>
        <ChartFrame
          title="Vì sao các xã dẫn đầu có điểm cao"
          subtitle="10 xã, phường điểm cao nhất; mỗi đoạn là phần điểm của một tiêu chí."
          columns={['Xã, phường', 'Hạng', 'Điểm', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]}
          rows={topScored.map((item) => [
            item.commune_name,
            item.rank,
            formatDecimal(Math.round(item.score * 10) / 10),
            ...CRITERION_ORDER.map((key) => formatDecimal(Math.round((item.criteria.find((entry) => entry.criterion === key)?.contribution ?? 0) * 10) / 10)),
          ])}
        >
          <Pending loading={scores.loading && !scores.data} error={scores.error}>
            <CriteriaContribution items={topScored} />
          </Pending>
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartFrame
          title="Điểm quan tâm theo nhóm"
          subtitle="Số điểm trong tỉnh, theo dữ liệu OpenStreetMap."
          columns={['Nhóm', 'Số điểm']}
          rows={poiBars.map((item) => [item.name, formatInteger(item.value)])}
        >
          <Pending loading={summary.loading} error={summary.error}>
            {poiBars.length > 0 ? <CategoryBars items={poiBars} unit="điểm" label="Số điểm quan tâm theo nhóm" /> : <p className="text-sm text-ink-600">Chưa có điểm quan tâm nào.</p>}
          </Pending>
        </ChartFrame>
        <ChartFrame
          title="Chiều dài đường theo loại"
          subtitle="Km đường, gồm cả ngõ và hẻm."
          columns={['Loại đường', 'Km']}
          rows={roadBars.map((item) => [item.name, formatInteger(item.value)])}
        >
          <Pending loading={summary.loading} error={summary.error}>
            {roadBars.length > 0 ? <CategoryBars items={roadBars} unit="km" label="Chiều dài đường theo loại" /> : <p className="text-sm text-ink-600">Chưa có dữ liệu đường.</p>}
          </Pending>
        </ChartFrame>
        <ChartFrame
          title="Mật độ dân số các xã, phường"
          subtitle="Số xã, phường theo mật độ; dân số là ước tính từ WorldPop."
          columns={['Người / km²', 'Số xã']}
          rows={DENSITY_BINS.map((bin, index) => [bin.label, densityBins[index]])}
        >
          <Pending loading={communes.loading} error={communes.error}>
            <DensityHistogram counts={densityBins} />
          </Pending>
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section aria-label="Xã, phường điểm cao nhất" className="flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-7">
          <div>
            <h2 className="text-base font-semibold text-ink-900">Xã, phường điểm cao nhất</h2>
            <p className="text-xs text-ink-500">Nhấn tên để mở trên bản đồ.</p>
          </div>
          <Pending loading={scores.loading && !scores.data} error={scores.error}>
            <TopCommunesTable items={tableRows} />
          </Pending>
        </section>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <ChartFrame
            title="Phân bố điểm đầu tư"
            subtitle="Số xã, phường theo khoảng điểm."
            columns={['Khoảng điểm', 'Số xã']}
            rows={scoreBinLabels(scoreCounts.length).map((label, index) => [label, scoreCounts[index]])}
          >
            <Pending loading={scores.loading} error={scores.error}>
              <ScoreHistogram counts={scoreCounts} />
            </Pending>
          </ChartFrame>
          <ChartFrame
            title="Quy mô khu công nghiệp"
            subtitle="Số khu theo diện tích; diện tích OpenStreetMap là ước tính."
            columns={['Diện tích (ha)', 'Số khu']}
            rows={PARK_SIZE_BINS.map((bin, index) => [bin.label, parkBins[index]])}
          >
            <Pending loading={parks.loading} error={parks.error}>
              {sum(parkBins) > 0 ? <ParkSizeHistogram counts={parkBins} /> : <p className="text-sm text-ink-600">Chưa có khu công nghiệp nào trong dữ liệu.</p>}
            </Pending>
          </ChartFrame>
        </div>
      </div>
    </div>
  )
}
