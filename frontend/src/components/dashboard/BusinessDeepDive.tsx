import { HeatMatrix, ScatterPlot, StackedBars, Treemap } from '../charts/AnalyticsCharts'
import ChartFrame from '../charts/ChartFrame'
import Donut from '../charts/Donut'
import { LorenzCurve, ParetoChart } from '../charts/MoreCharts'
import { useAsync } from '../../hooks/useAsync'
import { fetchPopulation } from '../../services/platformService'
import type { BusinessAnalytics } from '../../types/platform'
import { formatDecimal, formatInteger, formatPercent } from '../../utils/format'
import { INDUSTRY_COLORS, INDUSTRY_LABELS, LOCATION_TYPE_LABELS, UNIT_TYPE_LABELS } from '../../utils/labels'
import { gini, topShare } from '../../utils/stats'

const UNIT_COLORS: Record<string, string> = { ward: '#1d3a63', commune: '#0f766e' }
const LOCATION_COLORS: Record<string, string> = { headquarters: '#1d3a63', operating_site: '#0f766e', unknown: '#94a3b8' }
const TOP = 10
const TOP_INDUSTRIES = 5

export default function BusinessDeepDive({ data, onSelectIndustry, onSelectCommune }: { data: BusinessAnalytics; onSelectIndustry: (code: string) => void; onSelectCommune: (code: string) => void }) {
  const population = useAsync(() => fetchPopulation({}), [])
  if (data.total === 0) return null
  const people = Object.fromEntries((population.data?.rows ?? []).map((row) => [row.commune_code, row]))
  const industryData = data.industries.map((item) => ({ id: item.code, label: INDUSTRY_LABELS[item.code] ?? item.code, value: item.count, color: INDUSTRY_COLORS[item.code] }))
  const locationData = data.location_types.map((item) => ({ id: item.code, label: LOCATION_TYPE_LABELS[item.code] ?? item.code, value: item.count, color: LOCATION_COLORS[item.code] }))
  const withCompanies = data.matrix.filter((row) => row.total > 0)
  const topRows = [...withCompanies].sort((a, b) => b.total - a.total).slice(0, TOP)
  const topIndustries = data.industries.slice(0, TOP_INDUSTRIES).map((item) => item.code)
  const codes = data.industries.map((item) => item.code)
  const totals = data.matrix.map((row) => row.total)
  const giniValue = gini(totals)
  const joined = withCompanies
    .map((row) => ({ ...row, people: people[row.commune_code]?.population ?? null, unit_type: people[row.commune_code]?.unit_type ?? 'commune' }))
    .filter((row): row is typeof row & { people: number } => row.people !== null && row.people > 0)
  const unitTypes = ['ward', 'commune'].filter((type) => joined.some((row) => row.unit_type === type))
  const scatterGroups = unitTypes.map((type) => ({ key: type, label: UNIT_TYPE_LABELS[type] ?? type, color: UNIT_COLORS[type] }))
  const stackedSeries = [
    ...topIndustries.map((code) => ({ name: INDUSTRY_LABELS[code] ?? code, color: INDUSTRY_COLORS[code] ?? '#94a3b8', values: topRows.map((row) => row.counts[code] ?? 0) })),
    { name: 'Ngành khác', color: '#cbd5e1', values: topRows.map((row) => row.total - topIndustries.reduce((sum, code) => sum + (row.counts[code] ?? 0), 0)) },
  ]

  return (
    <section aria-label="Phân bố doanh nghiệp" className="mt-6">
      <h2 className="text-lg font-semibold text-ink-900">Phân bố doanh nghiệp</h2>
      <p className="mt-1 text-sm text-ink-500">
        Hệ số Gini số doanh nghiệp giữa các xã, phường: {formatDecimal(giniValue)} · 3 xã, phường dẫn đầu chiếm {formatPercent(topShare(totals, 3))} tổng số doanh nghiệp.
      </p>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <ChartFrame title="Quy mô ngành" subtitle="Diện tích ô tỷ lệ với số doanh nghiệp. Bấm một ngành để lọc" columns={['Ngành', 'Số doanh nghiệp']} rows={industryData.map((item) => [item.label, formatInteger(item.value)])}>
          <Treemap ariaLabel="Treemap doanh nghiệp theo ngành" unit="doanh nghiệp" data={industryData} onSelect={(datum) => datum.id && onSelectIndustry(datum.id)} />
        </ChartFrame>
        <ChartFrame title="Doanh nghiệp theo loại địa điểm" columns={['Loại', 'Số doanh nghiệp']} rows={locationData.map((item) => [item.label, formatInteger(item.value)])}>
          <Donut ariaLabel="Doanh nghiệp theo loại địa điểm" data={locationData} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title={`Cơ cấu ngành của ${TOP} xã, phường nhiều doanh nghiệp nhất`} subtitle={`Cột chồng, ${TOP_INDUSTRIES} ngành lớn nhất; bấm một xã để lọc`} columns={['Xã, phường', ...stackedSeries.map((item) => item.name)]} rows={topRows.map((row, index) => [row.commune_name, ...stackedSeries.map((item) => formatInteger(item.values[index]))])}>
          <StackedBars ariaLabel="Cơ cấu ngành theo xã, phường" unit="doanh nghiệp" categories={topRows.map((row) => row.commune_name)} series={stackedSeries} onSelect={(index) => onSelectCommune(topRows[index].commune_code)} />
        </ChartFrame>
        <ChartFrame title="Pareto doanh nghiệp theo xã, phường" columns={['Xã, phường', 'Số doanh nghiệp']} rows={[...withCompanies].sort((a, b) => b.total - a.total).map((row) => [row.commune_name, formatInteger(row.total)])}>
          <ParetoChart ariaLabel="Biểu đồ Pareto doanh nghiệp" color="#0f766e" unit="doanh nghiệp" items={withCompanies.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.total }))} onSelect={(datum) => datum.id && onSelectCommune(datum.id)} />
        </ChartFrame>
        <ChartFrame title="Đường cong Lorenz" subtitle="Mức tập trung doanh nghiệp" columns={['Chỉ số', 'Giá trị']} rows={[['Hệ số Gini', formatDecimal(giniValue)]]}>
          <LorenzCurve ariaLabel="Đường cong Lorenz doanh nghiệp" color="#0f766e" values={totals} yName="Doanh nghiệp cộng dồn (%)" />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title="Dân số và số doanh nghiệp" subtitle="Bấm một điểm để lọc theo xã, phường" columns={['Xã, phường', 'Dân số', 'Số doanh nghiệp']} rows={joined.map((row) => [row.commune_name, formatInteger(row.people), formatInteger(row.total)])}>
          <ScatterPlot ariaLabel="Scatter dân số và số doanh nghiệp" xName="Dân số" yName="Số doanh nghiệp" logX logY groups={scatterGroups} formatX={formatInteger} onSelect={onSelectCommune} points={joined.map((row) => ({ id: row.commune_code, label: row.commune_name, x: row.people, y: row.total, group: row.unit_type }))} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title={`Ngành theo ${TOP} xã, phường dẫn đầu`} subtitle="Heatmap số doanh nghiệp; bấm một hàng để lọc" columns={['Xã, phường', ...codes.map((code) => INDUSTRY_LABELS[code] ?? code)]} rows={topRows.map((row) => [row.commune_name, ...codes.map((code) => formatInteger(row.counts[code] ?? 0))])}>
          <HeatMatrix ariaLabel="Heatmap doanh nghiệp theo ngành và xã, phường" rows={topRows.map((row) => row.commune_name)} columns={codes.map((code) => INDUSTRY_LABELS[code] ?? code)} values={topRows.map((row) => codes.map((code) => row.counts[code] ?? 0))} formatValue={formatInteger} onSelectRow={(index) => onSelectCommune(topRows[index].commune_code)} />
        </ChartFrame>
      </div>
    </section>
  )
}
