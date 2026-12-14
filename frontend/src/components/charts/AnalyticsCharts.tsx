import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import type { CriterionKey, ScoredCommune } from '../../types/scoring'
import { formatDecimal, formatInteger } from '../../utils/format'
import { CRITERION_ORDER, CRITERION_SHORT } from '../../utils/labels'
import { echarts } from './echarts'
import { CHART_GRID, CHART_SURFACE, CHART_TEXT, CRITERION_COLORS } from './theme'

export const ANALYTICS_COLORS = {
  primary: '#257de0',
  gap: '#f47230',
  workers: '#00b894',
  heatLow: '#eef4fc',
  heatHigh: '#0b4ea2',
} as const

const DIMMED = 0.28
const axisLabel = { color: CHART_TEXT.secondary, fontSize: 11, formatter: (value: number) => formatInteger(value) }
const categoryLabel = { color: CHART_TEXT.primary, fontSize: 11 }
const splitLine = { lineStyle: { color: CHART_GRID } }
const integer = (value: unknown) => formatInteger(Number(value))
const opacityFor = (code: string, selected: string) => (selected && code !== selected ? DIMMED : 1)

type ClickParams = { data?: unknown; dataIndex: number; value?: unknown }

function Chart({ option, height, label, onClick }: { option: EChartsOption; height: number; label: string; onClick?: (params: ClickParams) => void }) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        notMerge
        lazyUpdate
        style={{ height }}
        onEvents={onClick ? { click: (params: ClickParams) => onClick(params) } : undefined}
      />
    </div>
  )
}

const codeOf = (params: ClickParams) => (params.data as { code?: string } | undefined)?.code

export interface ProvinceGap {
  code: string
  name: string
  gap: number
}

interface Selectable {
  selected: string
  onSelect: (code: string) => void
}

export function ProvinceGapRanking({ items, selected, onSelect }: { items: ProvinceGap[] } & Selectable) {
  const option: EChartsOption = {
    grid: { left: 8, right: 64, top: 8, bottom: 8, containLabel: true },
    tooltip: { trigger: 'item', formatter: (info) => `${(info as { name: string }).name}: ≈${integer((info as { value: number }).value)} người` },
    xAxis: {
      type: 'value',
      splitNumber: 3,
      axisLabel: { ...axisLabel, formatter: (value: number) => (value >= 1000 ? `${value / 1000}k` : String(value)) },
      splitLine,
    },
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.name), axisLabel: categoryLabel, axisTick: { show: false } },
    series: [
      {
        type: 'bar',
        barMaxWidth: 14,
        cursor: 'pointer',
        label: { show: true, position: 'right', color: CHART_TEXT.secondary, fontSize: 10, formatter: (info) => `≈${integer((info as { value: number }).value)}` },
        data: items.map((item) => ({
          code: item.code,
          name: item.name,
          value: Math.round(item.gap),
          itemStyle: { color: ANALYTICS_COLORS.gap, opacity: opacityFor(item.code, selected), borderRadius: [0, 4, 4, 0] },
        })),
      },
    ],
  }
  return (
    <Chart
      option={option}
      height={Math.max(260, items.length * 20 + 40)}
      label="Thiếu hụt chỗ ở theo tỉnh, thành phố"
      onClick={(params) => codeOf(params) && onSelect(codeOf(params) as string)}
    />
  )
}

export function GapConcentration({ items }: { items: ProvinceGap[] }) {
  const total = items.reduce((sum, item) => sum + item.gap, 0)
  let running = 0
  const points = items.map((item, index) => {
    running += item.gap
    return { value: [index + 1, total > 0 ? Math.round((running / total) * 1000) / 10 : 0], name: item.name }
  })
  const option: EChartsOption = {
    grid: { left: 8, right: 24, top: 16, bottom: 28, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (info) => {
        const point = info as unknown as { value: [number, number]; name: string }
        return `${point.value[0]} tỉnh đầu (đến ${point.name}): ${formatDecimal(point.value[1])}% thiếu hụt`
      },
    },
    xAxis: { type: 'value', min: 1, max: Math.max(items.length, 1), name: 'Số tỉnh, xếp theo thiếu hụt', nameLocation: 'middle', nameGap: 24, axisLabel, splitLine: { show: false } },
    yAxis: { type: 'value', max: 100, axisLabel: { ...axisLabel, formatter: (v: number) => `${v}%` }, splitLine },
    series: [
      {
        type: 'line',
        smooth: false,
        symbolSize: 8,
        lineStyle: { width: 2, color: ANALYTICS_COLORS.gap },
        itemStyle: { color: ANALYTICS_COLORS.gap, borderColor: CHART_SURFACE, borderWidth: 2 },
        areaStyle: { color: ANALYTICS_COLORS.gap, opacity: 0.08 },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: CHART_TEXT.secondary, type: 'dashed', width: 1 },
          label: { formatter: '80%', color: CHART_TEXT.secondary, fontSize: 10 },
          data: [{ yAxis: 80 }],
        },
        data: points,
      },
    ],
  }
  return <Chart option={option} height={300} label="Mức tập trung của thiếu hụt chỗ ở" />
}

export interface ProvinceWorkers {
  code: string
  name: string
  population: number
  workers: number
  gap: number
}

export function WorkerBubble({ items, selected, onSelect }: { items: ProvinceWorkers[] } & Selectable) {
  const maxGap = Math.max(...items.map((item) => item.gap), 1)
  const labelled = new Set([...items].sort((a, b) => b.gap - a.gap).slice(0, 3).map((item) => item.code))
  if (selected) labelled.add(selected)
  const option: EChartsOption = {
    grid: { left: 8, right: 32, top: 24, bottom: 32, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (info) => {
        const item = items[(info as { dataIndex: number }).dataIndex]
        return `${item.name}<br>Dân số: ${integer(item.population)}<br>Lao động KCN: ≈${integer(item.workers)}<br>≈${integer((item.workers / item.population) * 1000)} lao động KCN / 1.000 dân<br>Thiếu chỗ ở: ≈${integer(item.gap)}`
      },
    },
    xAxis: { type: 'log', name: 'Dân số', nameLocation: 'middle', nameGap: 26, axisLabel: { ...axisLabel, formatter: (v: number) => `${formatDecimal(v / 1e6)} tr` }, splitLine },
    yAxis: { type: 'log', name: 'Lao động KCN', axisLabel, splitLine },
    series: [
      {
        type: 'scatter',
        cursor: 'pointer',
        labelLayout: { hideOverlap: true },
        data: items.map((item) => ({
          code: item.code,
          value: [item.population, item.workers],
          symbolSize: 8 + 34 * Math.sqrt(item.gap / maxGap),
          itemStyle: { color: ANALYTICS_COLORS.workers, opacity: selected ? opacityFor(item.code, selected) : 0.75, borderColor: CHART_SURFACE, borderWidth: 1.5 },
          label: { show: labelled.has(item.code), formatter: item.name, position: 'right', color: CHART_TEXT.primary, fontSize: 11 },
        })),
      },
    ],
  }
  return (
    <Chart
      option={option}
      height={340}
      label="Lao động khu công nghiệp so với dân số, cỡ bong bóng là thiếu hụt"
      onClick={(params) => codeOf(params) && onSelect(codeOf(params) as string)}
    />
  )
}

export interface ProvinceParks {
  code: string
  name: string
  parks: { name: string; area: number }[]
}

export function ParkAreaTreemap({ items, selected, onSelect }: { items: ProvinceParks[] } & Selectable) {
  const totalArea = Math.max(1, items.reduce((sum, item) => sum + item.parks.reduce((total, park) => total + park.area, 0), 0))
  const option: EChartsOption = {
    tooltip: {
      formatter: (info) => {
        const node = info as unknown as { name: string; value: number; treePathInfo: { name: string }[] }
        const path = node.treePathInfo.map((item) => item.name).filter(Boolean)
        return `${path.join(' · ')}<br>≈${integer(node.value)} ha`
      },
    },
    series: [
      {
        type: 'treemap',
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        cursor: 'pointer',
        label: { show: true, formatter: '{b}', color: CHART_TEXT.inverse, fontSize: 10, overflow: 'truncate' },
        upperLabel: { show: true, height: 18, color: CHART_TEXT.inverse, fontSize: 11, fontWeight: 'bold', overflow: 'truncate' },
        levels: [
          { itemStyle: { borderWidth: 0, gapWidth: 3 }, upperLabel: { show: false } },
          { itemStyle: { borderWidth: 2, gapWidth: 1 } },
          { itemStyle: { borderColor: CHART_SURFACE, borderWidth: 1, gapWidth: 0 } },
        ],
        data: items.map((province) => {
          const active = !selected || province.code === selected
          return {
            code: province.code,
            name: province.name,
            itemStyle: { borderColor: active ? ANALYTICS_COLORS.heatHigh : '#9db9de', color: active ? ANALYTICS_COLORS.primary : '#c6dbf5' },
            children: province.parks.map((park) => ({
              code: province.code,
              name: park.name,
              value: Math.round(park.area),
              label: { show: park.area / totalArea > 0.004 },
            })),
          }
        }),
      },
    ],
  }
  return (
    <Chart
      option={option}
      height={360}
      label="Diện tích khu công nghiệp theo tỉnh và theo khu"
      onClick={(params) => codeOf(params) && onSelect(codeOf(params) as string)}
    />
  )
}

export interface HeatRow {
  code: string
  name: string
  mean: number
  criteria: Record<CriterionKey, number | null>
}

export function CriteriaHeatmap({ rows, selected, onSelect }: { rows: HeatRow[] } & Selectable) {
  const columns = ['Điểm TB', ...CRITERION_ORDER.map((key) => CRITERION_SHORT[key])]
  const cell = (x: number, y: number, value: number | null, code: string) => ({
    value: [x, y, value === null ? '-' : Math.round(value)],
    code,
    label: { color: value !== null && value >= 55 ? CHART_TEXT.inverse : CHART_TEXT.primary },
  })
  const data = rows.flatMap((row, y) => [cell(0, y, row.mean, row.code), ...CRITERION_ORDER.map((key, x) => cell(x + 1, y, row.criteria[key], row.code))])
  const option: EChartsOption = {
    grid: { left: 8, right: 8, top: 28, bottom: 48, containLabel: true },
    tooltip: {
      formatter: (info) => {
        const [x, y, value] = (info as unknown as { value: [number, number, number | string] }).value
        return `${rows[y].name} · ${columns[x]}: ${value === '-' ? 'chưa có dữ liệu' : `${value}/100`}`
      },
    },
    xAxis: { type: 'category', position: 'top', data: columns, axisLabel: { ...categoryLabel, interval: 0 }, axisTick: { show: false }, axisLine: { show: false }, splitArea: { show: false } },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((row) => row.name),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: {
        ...categoryLabel,
        formatter: (value: string, index: number) => (rows[index]?.code === selected ? `{strong|${value}}` : value),
        rich: { strong: { fontWeight: 'bold', color: ANALYTICS_COLORS.heatHigh, fontSize: 11 } },
      },
    },
    visualMap: {
      min: 0,
      max: 100,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemHeight: 140,
      itemWidth: 10,
      text: ['100', '0'],
      textStyle: { color: CHART_TEXT.secondary, fontSize: 10 },
      inRange: { color: [ANALYTICS_COLORS.heatLow, ANALYTICS_COLORS.heatHigh] },
      calculable: false,
    },
    series: [
      {
        type: 'heatmap',
        cursor: 'pointer',
        itemStyle: { borderColor: CHART_SURFACE, borderWidth: 2 },
        label: {
          show: true,
          fontSize: 10,
          formatter: (info) => String((info as unknown as { value: [number, number, number | string] }).value[2]),
        },
        emphasis: { itemStyle: { borderColor: CHART_TEXT.primary, borderWidth: 1 } },
        data,
      },
    ],
  }
  return (
    <Chart
      option={option}
      height={rows.length * 22 + 90}
      label="Bản đồ nhiệt điểm trung bình theo tiêu chí và tỉnh"
      onClick={(params) => codeOf(params) && onSelect(codeOf(params) as string)}
    />
  )
}

export interface BoxStat {
  code: string
  name: string
  min: number
  q1: number
  median: number
  q3: number
  max: number
  count: number
}

export function DensityBoxplot({ items, selected, onSelect }: { items: BoxStat[] } & Selectable) {
  const option: EChartsOption = {
    grid: { left: 8, right: 24, top: 8, bottom: 32, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (info) => {
        const item = items[(info as { dataIndex: number }).dataIndex]
        return `${item.name} (${item.count} xã, phường)<br>Cao nhất: ${integer(item.max)}<br>Tứ phân vị trên: ${integer(item.q3)}<br>Trung vị: ${integer(item.median)}<br>Tứ phân vị dưới: ${integer(item.q1)}<br>Thấp nhất: ${integer(item.min)}`
      },
    },
    xAxis: {
      type: 'log',
      name: 'Người/km²',
      nameLocation: 'middle',
      nameGap: 26,
      axisLabel: { ...axisLabel, formatter: (v: number) => (v >= 1 ? formatInteger(v) : formatDecimal(v)) },
      splitLine,
    },
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.name), axisLabel: categoryLabel, axisTick: { show: false } },
    series: [
      {
        type: 'boxplot',
        cursor: 'pointer',
        boxWidth: [4, 10],
        data: items.map((item) => ({
          code: item.code,
          value: [item.min, item.q1, item.median, item.q3, item.max],
          itemStyle: { color: '#dce9f8', borderColor: ANALYTICS_COLORS.primary, borderWidth: item.code === selected ? 2.5 : 1.5, opacity: opacityFor(item.code, selected) },
        })),
      },
    ],
  }
  return (
    <Chart
      option={option}
      height={Math.max(320, items.length * 22 + 60)}
      label="Phân bố mật độ dân số theo xã, phường"
      onClick={(params) => codeOf(params) && onSelect(codeOf(params) as string)}
    />
  )
}

export const PARK_SIZE_BINS: { label: string; max: number }[] = [
  { label: '< 50', max: 50 },
  { label: '50–100', max: 100 },
  { label: '100–200', max: 200 },
  { label: '200–300', max: 300 },
  { label: '300–500', max: 500 },
  { label: '500–1.000', max: 1000 },
  { label: '≥ 1.000', max: Infinity },
]

export function parkSizeCounts(areas: number[]): number[] {
  const counts = PARK_SIZE_BINS.map(() => 0)
  for (const area of areas) counts[PARK_SIZE_BINS.findIndex((bin) => area < bin.max)] += 1
  return counts
}

export function ParkSizeHistogram({ counts }: { counts: number[] }) {
  const option: EChartsOption = {
    grid: { left: 8, right: 16, top: 24, bottom: 28, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${integer(value)} khu` },
    xAxis: { type: 'category', name: 'Diện tích (ha)', nameLocation: 'middle', nameGap: 24, data: PARK_SIZE_BINS.map((bin) => bin.label), axisLabel: { color: CHART_TEXT.secondary, fontSize: 10 } },
    yAxis: { type: 'value', name: 'Số khu', minInterval: 1, axisLabel, splitLine },
    series: [
      {
        type: 'bar',
        barMaxWidth: 36,
        label: { show: true, position: 'top', color: CHART_TEXT.secondary, fontSize: 10 },
        itemStyle: { color: ANALYTICS_COLORS.primary, borderRadius: [4, 4, 0, 0] },
        data: counts,
      },
    ],
  }
  return <Chart option={option} height={260} label="Số khu công nghiệp theo quy mô diện tích" />
}

export function scoreBinLabels(count: number): string[] {
  const width = 100 / count
  return Array.from({ length: count }, (_, index) => `${Math.round(index * width)}–${Math.round((index + 1) * width)}`)
}

export function ScoreHistogram({ counts }: { counts: number[] }) {
  const option: EChartsOption = {
    grid: { left: 8, right: 16, top: 24, bottom: 28, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${integer(value)} xã, phường` },
    xAxis: { type: 'category', name: 'Điểm', nameLocation: 'middle', nameGap: 24, data: scoreBinLabels(counts.length), axisLabel: { color: CHART_TEXT.secondary, fontSize: 10 } },
    yAxis: { type: 'value', name: 'Số xã', minInterval: 1, axisLabel, splitLine },
    series: [{ type: 'bar', barCategoryGap: '12%', itemStyle: { color: ANALYTICS_COLORS.heatHigh, borderRadius: [3, 3, 0, 0] }, data: counts }],
  }
  return <Chart option={option} height={260} label="Phân bố điểm đầu tư của các xã, phường" />
}

export interface ParkBar {
  name: string
  met: number
  gap: number
}

export function ParkSupplyGapChart({ items }: { items: ParkBar[] }) {
  const option: EChartsOption = {
    grid: { left: 8, right: 24, top: 36, bottom: 8, containLabel: true },
    legend: { top: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `≈${integer(value)} người` },
    xAxis: { type: 'value', axisLabel, splitLine },
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.name), axisLabel: { ...categoryLabel, width: 130, overflow: 'truncate' }, axisTick: { show: false } },
    series: [
      { name: 'Đã có chỗ ở', type: 'bar', stack: 'need', barMaxWidth: 16, itemStyle: { color: ANALYTICS_COLORS.primary, borderColor: CHART_SURFACE, borderWidth: 1 }, data: items.map((item) => Math.round(item.met)) },
      { name: 'Còn thiếu', type: 'bar', stack: 'need', barMaxWidth: 16, itemStyle: { color: ANALYTICS_COLORS.gap, borderColor: CHART_SURFACE, borderWidth: 1, borderRadius: [0, 4, 4, 0] }, data: items.map((item) => Math.round(item.gap)) },
    ],
  }
  return <Chart option={option} height={Math.max(220, items.length * 28 + 60)} label="Nhu cầu chỗ ở theo khu công nghiệp" />
}

export function GapLollipop({ items }: { items: { name: string; value: number }[] }) {
  const option: EChartsOption = {
    grid: { left: 8, right: 48, top: 8, bottom: 8, containLabel: true },
    tooltip: { trigger: 'item', formatter: (info) => `${(info as { name: string }).name}: ≈${integer((info as { value: number }).value)} người` },
    xAxis: { type: 'value', axisLabel, splitLine },
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.name), axisLabel: categoryLabel, axisTick: { show: false } },
    series: [
      { type: 'bar', barWidth: 2, silent: true, itemStyle: { color: ANALYTICS_COLORS.gap }, data: items.map((item) => item.value) },
      {
        type: 'scatter',
        symbolSize: 12,
        itemStyle: { color: ANALYTICS_COLORS.gap, borderColor: CHART_SURFACE, borderWidth: 2 },
        label: { show: true, position: 'right', color: CHART_TEXT.primary, fontSize: 11, formatter: (info) => `≈${integer((info as { value: number }).value)}` },
        data: items.map((item) => ({ name: item.name, value: item.value })),
      },
    ],
  }
  return <Chart option={option} height={items.length * 30 + 30} label="Xã, phường thiếu chỗ ở nhiều nhất" />
}

export function CriteriaContribution({ items }: { items: ScoredCommune[] }) {
  const contribution = (item: ScoredCommune, key: CriterionKey) => {
    const found = item.criteria.find((entry) => entry.criterion === key)
    return found ? Math.round(found.contribution * 10) / 10 : 0
  }
  const option: EChartsOption = {
    grid: { left: 8, right: 24, top: 56, bottom: 8, containLabel: true },
    legend: { top: 0, textStyle: { color: CHART_TEXT.primary, fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${formatDecimal(Number(value))} điểm` },
    xAxis: { type: 'value', max: 100, axisLabel, splitLine },
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.commune_name), axisLabel: { ...categoryLabel, width: 120, overflow: 'truncate' }, axisTick: { show: false } },
    series: CRITERION_ORDER.map((key) => ({
      name: CRITERION_SHORT[key],
      type: 'bar' as const,
      stack: 'score',
      barMaxWidth: 16,
      itemStyle: { color: CRITERION_COLORS[key], borderColor: CHART_SURFACE, borderWidth: 1 },
      data: items.map((item) => contribution(item, key)),
    })),
  }
  return <Chart option={option} height={Math.max(260, items.length * 28 + 80)} label="Đóng góp của từng tiêu chí vào điểm" />
}
