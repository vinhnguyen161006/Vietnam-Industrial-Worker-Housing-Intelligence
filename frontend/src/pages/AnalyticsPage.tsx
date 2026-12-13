import { useMemo, useState } from 'react'

import {
  type BoxStat,
  DensityBoxplot,
  GapLollipop,
  type ParkBar,
  ParkSupplyGapChart,
  PopulationDensityScatter,
  PopulationTreemap,
  type ProvincePoint,
} from '../components/charts/AnalyticsCharts'
import ChartFrame from '../components/charts/ChartFrame'
import StatusPanel from '../components/common/StatusPanel'
import { useAsync } from '../hooks/useAsync'
import { fetchCommunes } from '../services/communeService'
import { DEFAULT_DEMAND_PARAMS, fetchDemand } from '../services/parkService'
import { fetchProvinces } from '../services/provinceService'
import { formatInteger } from '../utils/format'
import { LOCALITIES } from '../utils/localities'

function quantile(sorted: number[], q: number): number {
  const position = (sorted.length - 1) * q
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

export default function AnalyticsPage() {
  const [locality, setLocality] = useState(LOCALITIES[0].code)
  const provinces = useAsync(fetchProvinces, [])
  const communes = useAsync(() => Promise.all(LOCALITIES.map((item) => fetchCommunes(item.code))), [])
  const demand = useAsync(() => fetchDemand(locality, DEFAULT_DEMAND_PARAMS), [locality])

  const provincePoints = useMemo<ProvincePoint[]>(
    () =>
      (provinces.data?.items ?? [])
        .filter((item) => item.population !== null && item.population_density !== null)
        .map((item) => ({
          name: item.province_name,
          population: item.population ?? 0,
          density: item.population_density ?? 0,
          focus: LOCALITIES.some((locality) => locality.code === item.province_code),
        }))
        .sort((a, b) => b.population - a.population),
    [provinces.data],
  )

  const boxStats = useMemo<BoxStat[]>(
    () =>
      (communes.data ?? []).map((page, index) => {
        const values = page.items
          .map((item) => item.population_density)
          .filter((value): value is number => value !== null && value > 0)
          .sort((a, b) => a - b)
        return {
          name: LOCALITIES[index].name,
          min: values[0] ?? 0,
          q1: values.length ? quantile(values, 0.25) : 0,
          median: values.length ? quantile(values, 0.5) : 0,
          q3: values.length ? quantile(values, 0.75) : 0,
          max: values[values.length - 1] ?? 0,
          count: values.length,
        }
      }),
    [communes.data],
  )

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
        .slice(0, 10)
        .filter((item) => item.allocated_gap > 0)
        .map((item) => ({ name: item.commune_name, value: Math.round(item.allocated_gap) })),
    [demand.data],
  )
  const localityName = LOCALITIES.find((item) => item.code === locality)?.name ?? ''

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
            communes.reload()
            demand.reload()
          },
        }}
      >
        Không tải được dữ liệu: {provinces.error}
      </StatusPanel>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink-900">Phân tích</h1>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartFrame
          title="Dân số theo tỉnh, thành phố"
          subtitle="Diện tích ô tỷ lệ với dân số. Màu cam: Bắc Ninh, Hải Phòng, Đồng Nai."
          columns={['Tỉnh, thành phố', 'Dân số']}
          rows={provincePoints.map((item) => [item.name, formatInteger(item.population)])}
        >
          <PopulationTreemap items={provincePoints} />
        </ChartFrame>
        <ChartFrame
          title="Dân số và mật độ"
          subtitle="Mỗi điểm là một tỉnh, thành phố. Hai trục theo thang log."
          columns={['Tỉnh, thành phố', 'Dân số', 'Người/km²']}
          rows={provincePoints.map((item) => [item.name, formatInteger(item.population), formatInteger(item.density)])}
        >
          <PopulationDensityScatter items={provincePoints} />
        </ChartFrame>
      </div>

      <ChartFrame
        title="Mật độ dân số các xã, phường"
        subtitle="Hộp là khoảng giữa 50% số xã, vạch giữa là trung vị."
        columns={['Địa phương', 'Số xã', 'Thấp nhất', 'Trung vị', 'Cao nhất']}
        rows={boxStats.map((item) => [item.name, item.count, formatInteger(item.min), formatInteger(item.median), formatInteger(item.max)])}
      >
        {communes.error ? <p className="text-sm text-danger-600">Không tải được dữ liệu xã: {communes.error}</p> : <DensityBoxplot items={boxStats} />}
      </ChartFrame>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink-900">Nhà ở công nhân</h2>
          <div role="group" aria-label="Địa phương" className="flex gap-1 rounded-lg bg-ink-100 p-1">
            {LOCALITIES.map((item) => (
              <button
                key={item.code}
                type="button"
                aria-pressed={locality === item.code}
                onClick={() => setLocality(item.code)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  locality === item.code ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-600 hover:text-ink-900'
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>
        {demand.loading && <StatusPanel compact>Đang tính nhu cầu...</StatusPanel>}
        {demand.error && (
          <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: demand.reload }}>
            Không tải được nhu cầu nhà ở: {demand.error}
          </StatusPanel>
        )}
        {demand.data && demand.data.status !== 'ok' && (
          <StatusPanel compact>Chưa có số lao động khu công nghiệp của {localityName}.</StatusPanel>
        )}
        {demand.data && demand.data.status === 'ok' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartFrame
              title="Chỗ ở cho công nhân theo khu công nghiệp"
              subtitle={`12 KCN có nhu cầu lớn nhất ở ${localityName}. Số ước tính.`}
              columns={['Khu công nghiệp', 'Đã có chỗ ở', 'Còn thiếu']}
              rows={parkBars.map((item) => [item.name, formatInteger(item.met), formatInteger(item.gap)])}
            >
              <ParkSupplyGapChart items={parkBars} />
            </ChartFrame>
            <ChartFrame
              title="Xã, phường thiếu chỗ ở nhiều nhất"
              subtitle="Người cần thuê nhà, phân bổ theo khoảng cách tới KCN. Số ước tính."
              columns={['Xã, phường', 'Thiếu (người)']}
              rows={topGap.map((item) => [item.name, formatInteger(item.value)])}
            >
              {topGap.length > 0 ? <GapLollipop items={topGap} /> : <p className="text-sm text-ink-600">Không có xã nào thiếu chỗ ở.</p>}
            </ChartFrame>
          </div>
        )}
      </section>
    </div>
  )
}
