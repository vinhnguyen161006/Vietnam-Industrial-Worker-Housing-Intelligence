import { useCallback, useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'

import {
  type BoxStat,
  CriteriaContribution,
  CriteriaHeatmap,
  DensityBoxplot,
  GapConcentration,
  GapLollipop,
  type HeatRow,
  PARK_SIZE_BINS,
  type ParkBar,
  ParkAreaTreemap,
  ParkSizeHistogram,
  ParkSupplyGapChart,
  type ProvinceGap,
  ProvinceGapRanking,
  type ProvinceParks,
  type ProvinceWorkers,
  ScoreHistogram,
  WorkerBubble,
  parkSizeCounts,
  scoreBinLabels,
} from '../components/charts/AnalyticsCharts'
import ChartFrame from '../components/charts/ChartFrame'
import ProvinceSelect from '../components/common/ProvinceSelect'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import TopCommunesTable from '../components/tables/TopCommunesTable'
import { useAsync } from '../hooks/useAsync'
import { useProvinceOptions } from '../hooks/useProvinceOptions'
import { fetchCommunes } from '../services/communeService'
import { DEFAULT_DEMAND_PARAMS, fetchAllParks, fetchDemand, fetchProvinceDemand } from '../services/parkService'
import { fetchProvinces } from '../services/provinceService'
import { fetchProvinceScores, fetchScores } from '../services/scoringService'
import type { CriterionKey } from '../types/scoring'
import { formatDecimal, formatInteger } from '../utils/format'
import { CRITERION_LABELS, CRITERION_ORDER, CRITERION_SHORT } from '../utils/labels'

const TOP_COMMUNES = 10
const TABLE_ROWS = 15
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const approx = (value: number) => `≈${formatInteger(value)}`
const percent = (part: number, whole: number) => (whole > 0 ? `${formatDecimal(Math.round((part / whole) * 1000) / 10)}%` : '0%')

function quantile(sorted: number[], q: number): number {
  const position = (sorted.length - 1) * q
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

function Pending({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }) {
  if (error) return <p className="text-sm text-danger-600">Không tải được phần này: {error}</p>
  if (loading) return <p className="text-sm text-ink-500">Đang tải...</p>
  return <>{children}</>
}

export default function AnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const province = searchParams.get('province') ?? ''
  const { options, names } = useProvinceOptions()
  const provinceName = names.get(province) ?? ''

  const setProvince = useCallback(
    (code: string) => setSearchParams(code ? { province: code } : {}, { replace: true }),
    [setSearchParams],
  )
  const toggleProvince = useCallback((code: string) => setProvince(code === province ? '' : code), [province, setProvince])

  const provinces = useAsync(fetchProvinces, [])
  const provinceDemand = useAsync(() => fetchProvinceDemand(DEFAULT_DEMAND_PARAMS), [])
  const parks = useAsync(fetchAllParks, [])
  const provinceScores = useAsync(() => fetchProvinceScores(), [])
  const communes = useAsync(async () => {
    const list = provinces.data?.items ?? []
    const pages = await Promise.all(list.map((item) => fetchCommunes(item.province_code)))
    return list.map((item, index) => ({ code: item.province_code, name: item.province_name, items: pages[index].items }))
  }, [provinces.data])
  const scores = useAsync(() => fetchScores({ top_n: province ? 400 : TABLE_ROWS, province: province || undefined }), [province], true)
  const demand = useAsync(() => (province ? fetchDemand(province, DEFAULT_DEMAND_PARAMS) : Promise.resolve(null)), [province], true)

  const inScope = useCallback((code: string) => !province || code === province, [province])
  const demandItems = useMemo(() => provinceDemand.data?.items ?? [], [provinceDemand.data])
  const scoreItems = useMemo(() => provinceScores.data?.items ?? [], [provinceScores.data])
  const parkItems = useMemo(() => parks.data?.items ?? [], [parks.data])

  const gapItems = useMemo<ProvinceGap[]>(
    () =>
      demandItems
        .filter((item) => item.total_gap > 0)
        .map((item) => ({ code: item.province_code, name: item.province_name, gap: item.total_gap }))
        .sort((a, b) => b.gap - a.gap),
    [demandItems],
  )

  const workerItems = useMemo<ProvinceWorkers[]>(() => {
    const population = new Map((provinces.data?.items ?? []).map((item) => [item.province_code, item.population ?? 0]))
    return demandItems
      .filter((item) => (item.workers_total ?? 0) > 0 && (population.get(item.province_code) ?? 0) > 0)
      .map((item) => ({
        code: item.province_code,
        name: item.province_name,
        population: population.get(item.province_code) ?? 0,
        workers: item.workers_total ?? 0,
        gap: item.total_gap,
      }))
  }, [demandItems, provinces.data])

  const treemapItems = useMemo<ProvinceParks[]>(() => {
    const groups = new Map<string, ProvinceParks>()
    for (const park of parkItems) {
      const group = groups.get(park.province_code) ?? { code: park.province_code, name: names.get(park.province_code) ?? park.province_code, parks: [] }
      group.parks.push({ name: park.name, area: park.area_ha })
      groups.set(park.province_code, group)
    }
    return [...groups.values()]
  }, [parkItems, names])

  const heatRows = useMemo<HeatRow[]>(
    () =>
      scoreItems
        .map((item) => ({ code: item.province_code, name: names.get(item.province_code) ?? item.province_code, mean: item.mean_score, criteria: item.criteria }))
        .sort((a, b) => b.mean - a.mean),
    [scoreItems, names],
  )

  const boxStats = useMemo<BoxStat[]>(
    () =>
      (communes.data ?? [])
        .map((item) => {
          const values = item.items
            .map((commune) => commune.population_density)
            .filter((value): value is number => value !== null && value > 0)
            .sort((a, b) => a - b)
          return {
            code: item.code,
            name: item.name,
            min: values[0] ?? 0,
            q1: values.length ? quantile(values, 0.25) : 0,
            median: values.length ? quantile(values, 0.5) : 0,
            q3: values.length ? quantile(values, 0.75) : 0,
            max: values[values.length - 1] ?? 0,
            count: values.length,
          }
        })
        .filter((item) => item.count > 0)
        .sort((a, b) => b.median - a.median),
    [communes.data],
  )

  const scopedDemand = demandItems.filter((item) => inScope(item.province_code))
  const scopedScores = scoreItems.filter((item) => inScope(item.province_code))
  const scopedParks = parkItems.filter((item) => inScope(item.province_code))
  const scopedProvinces = (provinces.data?.items ?? []).filter((item) => inScope(item.province_code))

  const kpi = {
    population: sum(scopedProvinces.map((item) => item.population ?? 0)),
    parks: scopedParks.length,
    parkArea: sum(scopedParks.map((item) => item.area_ha)),
    workers: sum(scopedDemand.map((item) => item.workers_total ?? 0)),
    demand: sum(scopedDemand.map((item) => item.total_demand)),
    supply: sum(scopedDemand.map((item) => item.total_supply)),
    gap: sum(scopedDemand.map((item) => item.total_gap)),
    nationalGap: sum(demandItems.map((item) => item.total_gap)),
    communes: sum(scopedScores.map((item) => item.communes)),
    meanScore: 0,
    maxScore: Math.max(0, ...scopedScores.map((item) => item.max_score)),
    top100: sum(scopedScores.map((item) => item.top_100)),
  }
  kpi.meanScore = kpi.communes > 0 ? sum(scopedScores.map((item) => item.mean_score * item.communes)) / kpi.communes : 0

  const scoreCounts = useMemo(() => {
    const scoped = scoreItems.filter((item) => inScope(item.province_code))
    return scoped.length ? scoped[0].histogram.map((_, index) => sum(scoped.map((item) => item.histogram[index] ?? 0))) : []
  }, [scoreItems, inScope])
  const parkCounts = useMemo(() => parkSizeCounts(parkItems.filter((item) => inScope(item.province_code)).map((item) => item.area_ha)), [parkItems, inScope])

  const insights = useMemo(() => {
    const lines: string[] = []
    if (!province) {
      const total = sum(gapItems.map((item) => item.gap))
      let running = 0
      const count = gapItems.findIndex((item) => (running += item.gap) >= total * 0.8) + 1
      if (count > 0) lines.push(`${count} trên ${gapItems.length} tỉnh có thiếu hụt chiếm 80% tổng thiếu hụt chỗ ở.`)
      if (gapItems.length) lines.push(`Thiếu nhiều nhất: ${gapItems.slice(0, 3).map((item) => `${item.name} (${approx(item.gap)})`).join(', ')}.`)
      const noParks = demandItems.filter((item) => item.status === 'no parks').map((item) => item.province_name)
      if (noParks.length) lines.push(`${noParks.length} tỉnh chưa có khu công nghiệp trong dữ liệu: ${noParks.join(', ')}.`)
      const dense = [...workerItems].sort((a, b) => b.workers / b.population - a.workers / a.population)[0]
      if (dense) lines.push(`Tỷ lệ lao động KCN trên dân số cao nhất: ${dense.name} (${approx((dense.workers / dense.population) * 1000)} / 1.000 dân).`)
      return lines
    }
    const rank = gapItems.findIndex((item) => item.code === province)
    if (rank >= 0) lines.push(`Xếp thứ ${rank + 1}/${gapItems.length} tỉnh về thiếu hụt chỗ ở.`)
    const summary = scoreItems.find((item) => item.province_code === province)
    if (summary) {
      const ranked = CRITERION_ORDER.filter((key) => summary.criteria[key] !== null).sort((a, b) => (summary.criteria[b] ?? 0) - (summary.criteria[a] ?? 0))
      if (ranked.length > 1) {
        const label = (key: CriterionKey) => `${CRITERION_LABELS[key].toLowerCase()} (${Math.round(summary.criteria[key] ?? 0)}/100)`
        lines.push(`Mạnh nhất: ${label(ranked[0])}; yếu nhất: ${label(ranked[ranked.length - 1])}.`)
      }
    }
    const topPark = [...(demand.data?.parks ?? [])].sort((a, b) => b.gap - a.gap)[0]
    if (topPark && topPark.gap > 0) lines.push(`KCN thiếu chỗ ở nhiều nhất: ${topPark.name} (${approx(topPark.gap)} người).`)
    const best = scores.data?.items[0]
    if (best) lines.push(`Xã, phường điểm cao nhất: ${best.commune_name} (${Math.round(best.score)} điểm, hạng ${best.rank} cả nước).`)
    if (demand.data?.status === 'no parks') lines.push('Chưa có khu công nghiệp nào trong dữ liệu, nên thiếu hụt bằng 0.')
    return lines
  }, [province, gapItems, demandItems, workerItems, scoreItems, demand.data, scores.data])

  const parkBars = useMemo<ParkBar[]>(
    () =>
      [...(demand.data?.parks ?? [])]
        .sort((a, b) => b.demand - a.demand)
        .slice(0, 12)
        .map((item) => ({ name: item.name, met: Math.min(item.supply, item.demand), gap: item.gap })),
    [demand.data],
  )
  const topGap = useMemo(
    () =>
      [...(demand.data?.communes ?? [])]
        .sort((a, b) => b.allocated_gap - a.allocated_gap)
        .slice(0, TOP_COMMUNES)
        .filter((item) => item.allocated_gap > 0)
        .map((item) => ({ name: item.commune_name, value: Math.round(item.allocated_gap) })),
    [demand.data],
  )
  const tableRows = (scores.data?.items ?? []).slice(0, TABLE_ROWS)
  const topScored = (scores.data?.items ?? []).slice(0, TOP_COMMUNES)
  const scope = province ? provinceName : 'cả nước'

  if (provinces.loading) return <StatusPanel compact>Đang tải dữ liệu...</StatusPanel>
  if (provinces.error) {
    return (
      <StatusPanel
        compact
        tone="error"
        action={{
          label: 'Thử lại',
          onClick: () => {
            provinces.reload()
            provinceDemand.reload()
            parks.reload()
            provinceScores.reload()
            communes.reload()
            scores.reload()
            demand.reload()
          },
        }}
      >
        Không tải được dữ liệu: {provinces.error}
      </StatusPanel>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-100 bg-white/95 px-4 py-3 shadow-card backdrop-blur">
        <div className="flex min-w-0 items-baseline gap-3">
          <h1 className="text-xl font-semibold text-ink-900">Phân tích</h1>
          <p className="hidden text-xs text-ink-500 md:block">Nhấn vào một tỉnh trên biểu đồ để lọc toàn trang.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ProvinceSelect value={province} options={options} onChange={setProvince} allLabel="Cả nước" />
          {province && (
            <button
              type="button"
              onClick={() => setProvince('')}
              className="rounded-md border border-ink-200 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-50"
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Dân số" value={formatInteger(kpi.population)} detail={province ? provinceName : `${scopedProvinces.length} tỉnh, thành phố`} />
        <KpiCard label="Khu công nghiệp" value={formatInteger(kpi.parks)} detail={`${approx(kpi.parkArea)} ha`} />
        <KpiCard label="Lao động KCN" value={approx(kpi.workers)} detail={kpi.population > 0 ? `${approx((kpi.workers / kpi.population) * 1000)} / 1.000 dân` : undefined} />
        <KpiCard label="Cần chỗ thuê" value={approx(kpi.demand)} detail={`Đã đáp ứng ${percent(kpi.supply, kpi.demand)}`} />
        <KpiCard label="Còn thiếu" value={approx(kpi.gap)} detail={province ? `${percent(kpi.gap, kpi.nationalGap)} tổng thiếu hụt` : 'người cần thuê chưa có chỗ'} />
        <KpiCard
          label="Điểm xã trung bình"
          value={formatDecimal(Math.round(kpi.meanScore * 10) / 10)}
          detail={`Cao nhất ${Math.round(kpi.maxScore)} · ${formatInteger(kpi.top100)} xã trong top 100`}
        />
      </div>

      {province && (
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartFrame
            title="Chỗ ở cho công nhân theo khu công nghiệp"
            subtitle={`12 KCN có nhu cầu lớn nhất ở ${provinceName}. Số ước tính.`}
            columns={['Khu công nghiệp', 'Đã có chỗ ở', 'Còn thiếu']}
            rows={parkBars.map((item) => [item.name, approx(item.met), approx(item.gap)])}
          >
            <Pending loading={demand.loading && !demand.data} error={demand.error}>
              {parkBars.length > 0 ? <ParkSupplyGapChart items={parkBars} /> : <p className="text-sm text-ink-600">Chưa có khu công nghiệp nào của {provinceName} trong dữ liệu.</p>}
            </Pending>
          </ChartFrame>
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
            subtitle={`10 xã, phường điểm cao nhất của ${provinceName}; mỗi đoạn là phần điểm của một tiêu chí.`}
            columns={['Xã, phường', 'Hạng cả nước', 'Điểm', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]}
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
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <section aria-label="Điểm nổi bật" className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-4">
          <h2 className="text-base font-semibold text-ink-900">Điểm nổi bật · {scope}</h2>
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
          title="Diện tích khu công nghiệp"
          subtitle="Mỗi khối lớn là một tỉnh, mỗi ô nhỏ là một khu; diện tích ô tỷ lệ với số ha."
          columns={['Tỉnh, thành phố', 'Số khu', 'Diện tích (ha)']}
          rows={[...treemapItems]
            .map((item) => ({ name: item.name, count: item.parks.length, area: sum(item.parks.map((park) => park.area)) }))
            .sort((a, b) => b.area - a.area)
            .map((item) => [item.name, item.count, approx(item.area)])}
        >
          <Pending loading={parks.loading} error={parks.error}>
            <ParkAreaTreemap items={treemapItems} selected={province} onSelect={toggleProvince} />
          </Pending>
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <ChartFrame
          className="lg:col-span-5"
          title="Thiếu chỗ ở cho công nhân theo tỉnh"
          subtitle="Người cần thuê nhà chưa có chỗ, ước tính."
          columns={['Tỉnh, thành phố', 'Thiếu (người)']}
          rows={gapItems.map((item) => [item.name, approx(item.gap)])}
        >
          <Pending loading={provinceDemand.loading} error={provinceDemand.error}>
            <ProvinceGapRanking items={gapItems} selected={province} onSelect={toggleProvince} />
          </Pending>
        </ChartFrame>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          <ChartFrame
            title="Lao động khu công nghiệp và dân số"
            subtitle="Mỗi bong bóng là một tỉnh; cỡ bong bóng là thiếu hụt chỗ ở. Hai trục theo thang log. Số lao động là ước tính."
            columns={['Tỉnh, thành phố', 'Dân số', 'Lao động KCN', 'Trên 1.000 dân', 'Thiếu (người)']}
            rows={[...workerItems]
              .sort((a, b) => b.workers - a.workers)
              .map((item) => [item.name, formatInteger(item.population), approx(item.workers), approx((item.workers / item.population) * 1000), approx(item.gap)])}
          >
            <Pending loading={provinceDemand.loading} error={provinceDemand.error}>
              <WorkerBubble items={workerItems} selected={province} onSelect={toggleProvince} />
            </Pending>
          </ChartFrame>
          <ChartFrame
            title="Mức tập trung của thiếu hụt"
            subtitle="Phần trăm cộng dồn của tổng thiếu hụt khi cộng lần lượt các tỉnh thiếu nhiều nhất."
            columns={['Số tỉnh', 'Tỉnh thêm vào', 'Cộng dồn']}
            rows={(() => {
              const total = sum(gapItems.map((item) => item.gap))
              let running = 0
              return gapItems.map((item, index) => {
                running += item.gap
                return [index + 1, item.name, percent(running, total)]
              })
            })()}
          >
            <Pending loading={provinceDemand.loading} error={provinceDemand.error}>
              <GapConcentration items={gapItems} />
            </Pending>
          </ChartFrame>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <ChartFrame
          className="lg:col-span-7"
          title="Điểm trung bình theo tiêu chí"
          subtitle="Điểm 0–100 trung bình của các xã, phường mỗi tỉnh. Ô trống: chưa có dữ liệu."
          columns={['Tỉnh, thành phố', 'Điểm TB', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]}
          rows={heatRows.map((row) => [
            row.name,
            Math.round(row.mean),
            ...CRITERION_ORDER.map((key) => (row.criteria[key] === null ? '–' : Math.round(row.criteria[key] ?? 0))),
          ])}
        >
          <Pending loading={provinceScores.loading} error={provinceScores.error}>
            <CriteriaHeatmap rows={heatRows} selected={province} onSelect={toggleProvince} />
          </Pending>
        </ChartFrame>
        <ChartFrame
          className="lg:col-span-5"
          title="Mật độ dân số các xã, phường"
          subtitle="Hộp là khoảng giữa 50% số xã, phường; vạch giữa là trung vị."
          columns={['Tỉnh, thành phố', 'Số xã', 'Thấp nhất', 'Trung vị', 'Cao nhất']}
          rows={boxStats.map((item) => [item.name, item.count, formatInteger(item.min), formatInteger(item.median), formatInteger(item.max)])}
        >
          <Pending loading={communes.loading} error={communes.error}>
            <DensityBoxplot items={boxStats} selected={province} onSelect={toggleProvince} />
          </Pending>
        </ChartFrame>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section aria-label="Xã, phường điểm cao nhất" className="flex min-w-0 flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-7">
          <div>
            <h2 className="text-base font-semibold text-ink-900">Xã, phường điểm cao nhất · {scope}</h2>
            <p className="text-xs text-ink-500">Hạng tính trên cả nước. Nhấn tên để mở trên bản đồ.</p>
          </div>
          <Pending loading={scores.loading && !scores.data} error={scores.error}>
            <TopCommunesTable items={tableRows} provinceNames={names} />
          </Pending>
        </section>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <ChartFrame
            title={`Phân bố điểm đầu tư · ${scope}`}
            subtitle="Số xã, phường theo khoảng điểm."
            columns={['Khoảng điểm', 'Số xã']}
            rows={scoreBinLabels(scoreCounts.length).map((label, index) => [label, scoreCounts[index]])}
          >
            <Pending loading={provinceScores.loading} error={provinceScores.error}>
              <ScoreHistogram counts={scoreCounts} />
            </Pending>
          </ChartFrame>
          <ChartFrame
            title={`Quy mô khu công nghiệp · ${scope}`}
            subtitle="Số khu theo diện tích; diện tích OpenStreetMap là ước tính."
            columns={['Diện tích (ha)', 'Số khu']}
            rows={PARK_SIZE_BINS.map((bin, index) => [bin.label, parkCounts[index]])}
          >
            <Pending loading={parks.loading} error={parks.error}>
              {sum(parkCounts) > 0 ? <ParkSizeHistogram counts={parkCounts} /> : <p className="text-sm text-ink-600">Chưa có khu công nghiệp nào trong dữ liệu.</p>}
            </Pending>
          </ChartFrame>
        </div>
      </div>
    </div>
  )
}
