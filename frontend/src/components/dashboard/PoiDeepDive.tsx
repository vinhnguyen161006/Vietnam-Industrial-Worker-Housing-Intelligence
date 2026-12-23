import { BoxPlot, HeatMatrix, ScatterPlot, Treemap } from '../charts/AnalyticsCharts'
import BarList from '../charts/BarList'
import ChartFrame from '../charts/ChartFrame'
import { LorenzCurve, RoseChart } from '../charts/MoreCharts'
import { useAsync } from '../../hooks/useAsync'
import { fetchPopulation } from '../../services/platformService'
import type { PoiAnalytics } from '../../types/platform'
import { formatDecimal, formatInteger, formatPercent } from '../../utils/format'
import { POI_GROUP_COLORS, POI_GROUP_LABELS, UNIT_TYPE_LABELS } from '../../utils/labels'
import { gini, topShare } from '../../utils/stats'

const UNIT_COLORS: Record<string, string> = { ward: '#1d3a63', commune: '#0f766e' }
const HEAT_TOP = 15

export default function PoiDeepDive({ data, onSelectGroup, onSelectCommune }: { data: PoiAnalytics; onSelectGroup: (code: string) => void; onSelectCommune: (code: string) => void }) {
  const population = useAsync(() => fetchPopulation({}), [])
  if (data.total === 0) return null
  const people = Object.fromEntries((population.data?.rows ?? []).map((row) => [row.commune_code, row]))
  const groupData = data.groups.map((item) => ({ id: item.code, label: POI_GROUP_LABELS[item.code] ?? item.code, value: item.count, color: POI_GROUP_COLORS[item.code] }))
  const joined = data.matrix
    .map((row) => ({ ...row, people: people[row.commune_code]?.population ?? null, unit_type: people[row.commune_code]?.unit_type ?? 'commune' }))
    .filter((row): row is typeof row & { people: number } => row.people !== null && row.people > 0)
  const perThousand = joined.map((row) => ({ ...row, rate: (row.total / row.people) * 1000 })).sort((a, b) => a.rate - b.rate)
  const lowest = perThousand.slice(0, 10)
  const unitTypes = ['ward', 'commune'].filter((type) => joined.some((row) => row.unit_type === type))
  const scatterGroups = unitTypes.map((type) => ({ key: type, label: UNIT_TYPE_LABELS[type] ?? type, color: UNIT_COLORS[type] }))
  const heatRows = [...joined].sort((a, b) => b.total - a.total).slice(0, HEAT_TOP)
  const codes = data.groups.map((item) => item.code)
  const totals = data.matrix.map((row) => row.total)
  const giniValue = gini(totals)

  return (
    <section aria-label="Phân bố điểm quan tâm" className="mt-6">
      <h2 className="text-lg font-semibold text-ink-900">Phân bố điểm quan tâm</h2>
      <p className="mt-1 text-sm text-ink-500">
        Hệ số Gini số điểm giữa các xã, phường: {formatDecimal(giniValue)} · 10 xã, phường nhiều điểm nhất chiếm {formatPercent(topShare(totals, 10))} tổng số điểm.
      </p>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <ChartFrame title="Cơ cấu nhóm điểm quan tâm" subtitle="Diện tích ô tỷ lệ với số điểm. Bấm một nhóm để lọc" columns={['Nhóm', 'Số điểm']} rows={groupData.map((item) => [item.label, formatInteger(item.value)])}>
          <Treemap ariaLabel="Treemap nhóm điểm quan tâm" unit="điểm" data={groupData} onSelect={(datum) => datum.id && onSelectGroup(datum.id)} />
        </ChartFrame>
        <ChartFrame title="Số điểm theo nhóm" subtitle="Bán kính cột tỷ lệ với số điểm" columns={['Nhóm', 'Số điểm']} rows={groupData.map((item) => [item.label, formatInteger(item.value)])}>
          <RoseChart ariaLabel="Biểu đồ hoa hồng điểm quan tâm theo nhóm" unit="điểm" data={groupData} onSelect={(datum) => datum.id && onSelectGroup(datum.id)} />
        </ChartFrame>
        <ChartFrame title="Dân số và số điểm quan tâm" subtitle="Bấm một điểm để lọc theo xã, phường" columns={['Xã, phường', 'Dân số', 'Số điểm']} rows={joined.map((row) => [row.commune_name, formatInteger(row.people), formatInteger(row.total)])}>
          <ScatterPlot ariaLabel="Scatter dân số và số điểm quan tâm" xName="Dân số" yName="Số điểm" logX logY groups={scatterGroups} formatX={formatInteger} onSelect={onSelectCommune} points={joined.filter((row) => row.total > 0).map((row) => ({ id: row.commune_code, label: row.commune_name, x: row.people, y: row.total, group: row.unit_type }))} />
        </ChartFrame>
        <ChartFrame title="Mười xã, phường ít điểm nhất trên 1.000 dân" subtitle="Xếp theo số điểm trên 1.000 dân, từ thấp đến cao" columns={['Xã, phường', 'Điểm/1.000 dân']} rows={lowest.map((row) => [row.commune_name, formatDecimal(row.rate)])}>
          <BarList ariaLabel="Mười xã, phường ít điểm quan tâm nhất trên 1.000 dân" color="#b45309" unit="điểm/1.000 dân" data={lowest.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.rate }))} onSelect={(datum) => datum.id && onSelectCommune(datum.id)} />
        </ChartFrame>
        <ChartFrame title="Mật độ điểm theo loại đơn vị" subtitle="Box plot điểm/km², thang log" columns={['Loại', 'Số đơn vị']} rows={scatterGroups.map((group) => [group.label, formatInteger(joined.filter((row) => row.unit_type === group.key).length)])}>
          <BoxPlot ariaLabel="Box plot mật độ điểm quan tâm theo loại đơn vị" yName="Điểm/km²" log groups={scatterGroups.map((group) => ({ label: group.label, color: group.color, values: joined.filter((row) => row.unit_type === group.key && row.per_km2 > 0).map((row) => row.per_km2) }))} />
        </ChartFrame>
        <ChartFrame title="Đường cong Lorenz" subtitle="Mức tập trung điểm quan tâm" columns={['Chỉ số', 'Giá trị']} rows={[['Hệ số Gini', formatDecimal(giniValue)]]}>
          <LorenzCurve ariaLabel="Đường cong Lorenz điểm quan tâm" values={totals} yName="Số điểm cộng dồn (%)" />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title={`Điểm trên 10.000 dân, ${HEAT_TOP} xã, phường nhiều điểm nhất`} subtitle="Heatmap theo nhóm; bấm một hàng để lọc" columns={['Xã, phường', ...codes.map((code) => POI_GROUP_LABELS[code] ?? code)]} rows={heatRows.map((row) => [row.commune_name, ...codes.map((code) => formatDecimal(((row.counts[code] ?? 0) / row.people) * 10000))])}>
          <HeatMatrix ariaLabel="Heatmap điểm quan tâm trên 10.000 dân" rows={heatRows.map((row) => row.commune_name)} columns={codes.map((code) => POI_GROUP_LABELS[code] ?? code)} values={heatRows.map((row) => codes.map((code) => ((row.counts[code] ?? 0) / row.people) * 10000))} onSelectRow={(index) => onSelectCommune(heatRows[index].commune_code)} />
        </ChartFrame>
      </div>
    </section>
  )
}
