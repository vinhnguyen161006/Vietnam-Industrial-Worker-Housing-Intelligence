import { HeatMatrix, ScatterPlot, StackedBars, Treemap } from '../charts/AnalyticsCharts'
import ChartFrame from '../charts/ChartFrame'
import Donut from '../charts/Donut'
import { SankeyChart } from '../charts/ExtraCharts'
import { LorenzCurve, ParetoChart, Sunburst } from '../charts/MoreCharts'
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
const FLOW_COMMUNES = 8
const RING_COMMUNES = 4
const OTHER_COMMUNES = 'Xã, phường khác'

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
  const flowRows = topRows.slice(0, FLOW_COMMUNES)
  const flowLinks = topIndustries.flatMap((code) => {
    const label = INDUSTRY_LABELS[code] ?? code
    const inTop = flowRows.map((row) => ({ source: label, target: row.commune_name, value: row.counts[code] ?? 0 }))
    const rest = (data.industries.find((item) => item.code === code)?.count ?? 0) - inTop.reduce((sum, link) => sum + link.value, 0)
    return [...inTop, { source: label, target: OTHER_COMMUNES, value: rest }].filter((link) => link.value > 0)
  })
  const flowNodes = [
    ...topIndustries.map((code) => ({ name: INDUSTRY_LABELS[code] ?? code, color: INDUSTRY_COLORS[code] ?? '#94a3b8' })),
    ...flowRows.map((row) => ({ name: row.commune_name, color: '#1d3a63' })),
    { name: OTHER_COMMUNES, color: '#94a3b8' },
  ].filter((node) => flowLinks.some((link) => link.source === node.name || link.target === node.name))
  const flowCommune = Object.fromEntries(flowRows.map((row) => [row.commune_name, row.commune_code]))
  const flowIndustry = Object.fromEntries(topIndustries.map((code) => [INDUSTRY_LABELS[code] ?? code, code]))
  const ringOther = data.industries.slice(TOP_INDUSTRIES).reduce((sum, item) => sum + item.count, 0)
  const ringMain = data.industries.slice(0, TOP_INDUSTRIES).filter((item) => item.count > 0).map((item) => {
    const ranked = withCompanies.map((row) => ({ name: row.commune_name, value: row.counts[item.code] ?? 0 })).filter((child) => child.value > 0).sort((a, b) => b.value - a.value)
    const head = ranked.slice(0, RING_COMMUNES)
    const rest = item.count - head.reduce((sum, child) => sum + child.value, 0)
    return { name: INDUSTRY_LABELS[item.code] ?? item.code, color: INDUSTRY_COLORS[item.code], value: item.count, children: rest > 0 ? [...head, { name: 'Nơi khác', value: rest }] : head }
  })
  const ring = ringOther > 0 ? [...ringMain, { name: 'Ngành khác', color: '#cbd5e1', value: ringOther, children: [] as { name: string; value: number }[] }] : ringMain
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
        <ChartFrame title="Quy mô ngành" columns={['Ngành', 'Số doanh nghiệp']} rows={industryData.map((item) => [item.label, formatInteger(item.value)])}>
          <Treemap ariaLabel="Treemap doanh nghiệp theo ngành" unit="doanh nghiệp" data={industryData} onSelect={(datum) => datum.id && onSelectIndustry(datum.id)} />
        </ChartFrame>
        <ChartFrame title="Doanh nghiệp theo loại địa điểm" columns={['Loại', 'Số doanh nghiệp']} rows={locationData.map((item) => [item.label, formatInteger(item.value)])}>
          <Donut ariaLabel="Doanh nghiệp theo loại địa điểm" data={locationData} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title={`Cơ cấu ngành của ${TOP} xã, phường nhiều doanh nghiệp nhất`} columns={['Xã, phường', ...stackedSeries.map((item) => item.name)]} rows={topRows.map((row, index) => [row.commune_name, ...stackedSeries.map((item) => formatInteger(item.values[index]))])}>
          <StackedBars ariaLabel="Cơ cấu ngành theo xã, phường" unit="doanh nghiệp" categories={topRows.map((row) => row.commune_name)} series={stackedSeries} onSelect={(index) => onSelectCommune(topRows[index].commune_code)} />
        </ChartFrame>
        <ChartFrame title="Pareto doanh nghiệp theo xã, phường" columns={['Xã, phường', 'Số doanh nghiệp']} rows={[...withCompanies].sort((a, b) => b.total - a.total).map((row) => [row.commune_name, formatInteger(row.total)])}>
          <ParetoChart ariaLabel="Biểu đồ Pareto doanh nghiệp" color="#0f766e" unit="doanh nghiệp" items={withCompanies.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.total }))} onSelect={(datum) => datum.id && onSelectCommune(datum.id)} />
        </ChartFrame>
        <ChartFrame title="Đường cong Lorenz" columns={['Chỉ số', 'Giá trị']} rows={[['Hệ số Gini', formatDecimal(giniValue)]]}>
          <LorenzCurve ariaLabel="Đường cong Lorenz doanh nghiệp" color="#0f766e" values={totals} yName="Doanh nghiệp cộng dồn (%)" />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title="Dân số và số doanh nghiệp" columns={['Xã, phường', 'Dân số', 'Số doanh nghiệp']} rows={joined.map((row) => [row.commune_name, formatInteger(row.people), formatInteger(row.total)])}>
          <ScatterPlot ariaLabel="Scatter dân số và số doanh nghiệp" xName="Dân số" yName="Số doanh nghiệp" logX logY groups={scatterGroups} formatX={formatInteger} onSelect={onSelectCommune} points={joined.map((row) => ({ id: row.commune_code, label: row.commune_name, x: row.people, y: row.total, group: row.unit_type }))} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title={`Dòng doanh nghiệp từ ngành tới ${FLOW_COMMUNES} xã, phường dẫn đầu`} columns={['Ngành', 'Xã, phường', 'Số doanh nghiệp']} rows={flowLinks.map((link) => [link.source, link.target, formatInteger(link.value)])}>
          <SankeyChart ariaLabel="Sankey doanh nghiệp theo ngành và xã, phường" unit="doanh nghiệp" nodes={flowNodes} links={flowLinks} onSelect={(name) => { if (flowCommune[name]) onSelectCommune(flowCommune[name]); else if (flowIndustry[name]) onSelectIndustry(flowIndustry[name]) }} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title="Ngành và nơi tập trung" columns={['Ngành', 'Xã, phường', 'Số doanh nghiệp']} rows={ring.flatMap((node) => (node.children.length ? node.children.map((child) => [node.name, child.name, formatInteger(child.value)]) : [[node.name, '—', formatInteger(node.value)]]))}>
          <Sunburst ariaLabel="Sunburst ngành và xã, phường" unit="doanh nghiệp" height={420} data={ring} />
        </ChartFrame>
        <ChartFrame className="lg:col-span-2" title={`Ngành theo ${TOP} xã, phường dẫn đầu`} columns={['Xã, phường', ...codes.map((code) => INDUSTRY_LABELS[code] ?? code)]} rows={topRows.map((row) => [row.commune_name, ...codes.map((code) => formatInteger(row.counts[code] ?? 0))])}>
          <HeatMatrix ariaLabel="Heatmap doanh nghiệp theo ngành và xã, phường" rows={topRows.map((row) => row.commune_name)} columns={codes.map((code) => INDUSTRY_LABELS[code] ?? code)} values={topRows.map((row) => codes.map((code) => row.counts[code] ?? 0))} formatValue={formatInteger} onSelectRow={(index) => onSelectCommune(topRows[index].commune_code)} />
        </ChartFrame>
      </div>
    </section>
  )
}
