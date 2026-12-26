import { BoxPlot, ColumnChart, HeatMatrix, ScatterPlot, Treemap } from '../charts/AnalyticsCharts'
import ChartFrame from '../charts/ChartFrame'
import { Beeswarm, Dumbbell } from '../charts/ExtraCharts'
import { LorenzCurve, ParetoChart } from '../charts/MoreCharts'
import type { PopulationRow } from '../../types/platform'
import { formatDecimal, formatInteger, formatPercent } from '../../utils/format'
import { UNIT_TYPE_LABELS } from '../../utils/labels'
import { equalBins, gini, topShare } from '../../utils/stats'

const UNIT_COLORS: Record<string, string> = { ward: '#1d3a63', commune: '#0f766e' }
const HEAT_TOP = 15
const DUMBBELL_TOP = 20

export default function PopulationDeepDive({ rows, onSelect }: { rows: PopulationRow[]; onSelect: (code: string) => void }) {
  const usable = rows.filter((row): row is PopulationRow & { population: number; density: number } => row.population !== null && row.density !== null)
  if (usable.length === 0) return null
  const populations = usable.map((row) => row.population)
  const bins = equalBins(populations)
  const binLabels = bins.map((bin) => `${formatInteger(bin.from)}–${formatInteger(bin.to)}`)
  const unitTypes = ['ward', 'commune'].filter((type) => usable.some((row) => row.unit_type === type))
  const groups = unitTypes.map((type) => ({ key: type, label: UNIT_TYPE_LABELS[type] ?? type, color: UNIT_COLORS[type] }))
  const byPopulation = [...usable].sort((a, b) => b.population - a.population)
  const heatRows = byPopulation.slice(0, HEAT_TOP)
  const maxima = [Math.max(...usable.map((row) => row.population)), Math.max(...usable.map((row) => row.area_km2)), Math.max(...usable.map((row) => row.density))]
  const heatValues = heatRows.map((row) => [row.population, row.area_km2, row.density].map((value, index) => (maxima[index] > 0 ? (value / maxima[index]) * 100 : 0)))
  const giniValue = gini(populations)
  const swarm = groups.map((group) => ({ ...group, points: usable.filter((row) => row.unit_type === group.key).map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.density })) }))
  const dumbbell = byPopulation
    .filter((row): row is typeof row & { population_worldpop: number } => typeof row.population_worldpop === 'number' && row.population_worldpop > 0)
    .slice(0, DUMBBELL_TOP)
    .map((row) => ({ id: row.commune_code, label: row.commune_name, left: row.population, right: row.population_worldpop }))
  const top10 = topShare(populations, 10)

  return (
    <section aria-label="Phân bố và tập trung dân số" className="mt-6">
      <h2 className="text-lg font-semibold text-ink-900">Phân bố và tập trung dân số</h2>
      <p className="mt-1 text-sm text-ink-500">
        Hệ số Gini dân số giữa các xã, phường: {formatDecimal(giniValue)} · 10 đơn vị đông dân nhất chiếm {formatPercent(top10)} dân số.
      </p>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <ChartFrame title="Phân phối dân số" columns={['Khoảng dân số', 'Số xã, phường']} rows={bins.map((bin, index) => [binLabels[index], formatInteger(bin.count)])}>
          <ColumnChart ariaLabel="Histogram phân phối dân số" labels={binLabels} values={bins.map((bin) => bin.count)} xName="Dân số (người)" />
        </ChartFrame>
        <ChartFrame title="Mật độ theo loại đơn vị" columns={['Loại', 'Số đơn vị']} rows={groups.map((group) => [group.label, formatInteger(usable.filter((row) => row.unit_type === group.key).length)])}>
          <BoxPlot ariaLabel="Box plot mật độ dân số theo loại đơn vị" yName="Người/km²" log groups={groups.map((group) => ({ label: group.label, color: group.color, values: usable.filter((row) => row.unit_type === group.key).map((row) => row.density) }))} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title="Dân số và diện tích" columns={['Xã, phường', 'Diện tích (km²)', 'Dân số']} rows={usable.map((row) => [row.commune_name, formatDecimal(row.area_km2), formatInteger(row.population)])}>
          <ScatterPlot ariaLabel="Scatter dân số và diện tích" xName="Diện tích (km²)" yName="Dân số" logX groups={groups} onSelect={onSelect} points={usable.map((row) => ({ id: row.commune_code, label: row.commune_name, x: row.area_km2, y: row.population, group: row.unit_type }))} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title="Quy mô dân số theo xã, phường" columns={['Xã, phường', 'Dân số']} rows={byPopulation.map((row) => [row.commune_name, formatInteger(row.population)])}>
          <Treemap ariaLabel="Treemap phân bố dân số" unit="người" onSelect={(datum) => datum.id && onSelect(datum.id)} data={byPopulation.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.population, color: UNIT_COLORS[row.unit_type] }))} />
        </ChartFrame>
        <ChartFrame title="Đường cong Lorenz" columns={['Chỉ số', 'Giá trị']} rows={[['Hệ số Gini', formatDecimal(giniValue)], ['Tỷ trọng 10 đơn vị đông nhất', formatPercent(top10)]]}>
          <LorenzCurve ariaLabel="Đường cong Lorenz dân số" values={populations} yName="Dân số cộng dồn (%)" />
        </ChartFrame>
        <ChartFrame title="Pareto dân số" columns={['Xã, phường', 'Dân số']} rows={byPopulation.map((row) => [row.commune_name, formatInteger(row.population)])}>
          <ParetoChart ariaLabel="Biểu đồ Pareto dân số" unit="người" onSelect={(datum) => datum.id && onSelect(datum.id)} items={usable.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.population }))} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title="Mật độ dân số từng xã, phường" columns={['Xã, phường', 'Loại', 'Mật độ (≈ người/km²)']} rows={swarm.flatMap((group) => group.points.map((point) => [point.label, group.label, formatInteger(point.value)]))}>
          <Beeswarm ariaLabel="Biểu đồ chấm mật độ dân số theo loại đơn vị" xName="≈ Người/km²" log unit="người/km²" groups={swarm} onSelect={onSelect} />
        </ChartFrame>
        {dumbbell.length > 0 && (
          <ChartFrame className="lg:col-span-2" title="Dân số chính thức và ước tính WorldPop" columns={['Xã, phường', 'Công văn 2896', 'WorldPop (≈)']} rows={dumbbell.map((row) => [row.label, formatInteger(row.left), formatInteger(row.right)])}>
            <Dumbbell ariaLabel="So sánh dân số chính thức và ước tính WorldPop" leftName="Công văn 2896" rightName="WorldPop (≈)" unit="người" rows={dumbbell} onSelect={onSelect} />
          </ChartFrame>
        )}
        <ChartFrame className="lg:col-span-2" title={`So sánh ${HEAT_TOP} xã, phường đông dân nhất (% so với cao nhất)`} columns={['Xã, phường', 'Dân số', 'Diện tích (km²)', 'Mật độ (≈ người/km²)']} rows={heatRows.map((row) => [row.commune_name, formatInteger(row.population), formatDecimal(row.area_km2), formatInteger(row.density)])}>
          <HeatMatrix ariaLabel="Heatmap so sánh các xã, phường" rows={heatRows.map((row) => row.commune_name)} columns={['Dân số', 'Diện tích', 'Mật độ']} values={heatValues} formatValue={(value) => `${formatInteger(value)}%`} onSelectRow={(index) => onSelect(heatRows[index].commune_code)} />
        </ChartFrame>
      </div>
    </section>
  )
}
