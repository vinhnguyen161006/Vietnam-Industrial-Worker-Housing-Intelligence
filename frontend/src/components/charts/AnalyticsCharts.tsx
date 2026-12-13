import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import { formatDecimal, formatInteger } from '../../utils/format'
import { echarts } from './echarts'
import { CHART_GRID, CHART_SURFACE, CHART_TEXT } from './theme'

export const ANALYTICS_COLORS = { focus: '#f47230', other: '#9aa7ba', primary: '#257de0', gap: '#f47230' } as const

const axisLabel = { color: CHART_TEXT.secondary, fontSize: 11, formatter: (value: number) => formatInteger(value) }
const splitLine = { lineStyle: { color: CHART_GRID } }
const integer = (value: unknown) => formatInteger(Number(value))

function Chart({ option, height, label }: { option: EChartsOption; height: number; label: string }) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore echarts={echarts} option={option} notMerge lazyUpdate style={{ height }} />
    </div>
  )
}

export interface ProvincePoint {
  name: string
  population: number
  density: number
  focus: boolean
}

export function PopulationTreemap({ items }: { items: ProvincePoint[] }) {
  const option: EChartsOption = {
    tooltip: { formatter: (info) => `${(info as { name: string }).name}: ${integer((info as { value: number }).value)} người` },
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
        label: { show: true, formatter: '{b}', color: CHART_TEXT.inverse, fontSize: 11 },
        itemStyle: { borderColor: CHART_SURFACE, borderWidth: 2, gapWidth: 2 },
        data: items.map((item) => ({
          name: item.name,
          value: item.population,
          itemStyle: { color: item.focus ? ANALYTICS_COLORS.focus : '#5f86b5' },
        })),
      },
    ],
  }
  return <Chart option={option} height={340} label="Treemap dân số 34 tỉnh, thành phố" />
}

export function PopulationDensityScatter({ items }: { items: ProvincePoint[] }) {
  const series = (focus: boolean, name: string, color: string) => ({
    type: 'scatter' as const,
    name,
    symbolSize: focus ? 14 : 9,
    itemStyle: { color, borderColor: CHART_SURFACE, borderWidth: 2 },
    label: focus ? { show: true, formatter: '{@[2]}', position: 'right' as const, color: CHART_TEXT.primary, fontSize: 11 } : undefined,
    data: items.filter((item) => item.focus === focus).map((item) => [item.population, item.density, item.name]),
  })
  const option: EChartsOption = {
    grid: { left: 8, right: 24, top: 48, bottom: 32, containLabel: true },
    legend: { top: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: {
      trigger: 'item',
      formatter: (info) => {
        const value = (info as unknown as { value: [number, number, string] }).value
        return `${value[2]}<br>Dân số: ${integer(value[0])}<br>Mật độ: ${integer(value[1])} người/km²`
      },
    },
    xAxis: { type: 'log', name: 'Dân số', nameLocation: 'middle', nameGap: 26, axisLabel: { ...axisLabel, formatter: (v: number) => `${formatDecimal(v / 1e6)} tr` }, splitLine },
    yAxis: { type: 'log', name: 'Người/km²', axisLabel, splitLine },
    series: [series(false, 'Tỉnh, thành khác', ANALYTICS_COLORS.other), series(true, 'Địa phương trọng điểm', ANALYTICS_COLORS.focus)],
  }
  return <Chart option={option} height={340} label="Biểu đồ phân tán dân số và mật độ" />
}

export interface BoxStat {
  name: string
  min: number
  q1: number
  median: number
  q3: number
  max: number
  count: number
}

export function DensityBoxplot({ items }: { items: BoxStat[] }) {
  const option: EChartsOption = {
    grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (info) => {
        const item = items[(info as { dataIndex: number }).dataIndex]
        return `${item.name} (${item.count} xã, phường)<br>Cao nhất: ${integer(item.max)}<br>Tứ phân vị trên: ${integer(item.q3)}<br>Trung vị: ${integer(item.median)}<br>Tứ phân vị dưới: ${integer(item.q1)}<br>Thấp nhất: ${integer(item.min)}`
      },
    },
    xAxis: { type: 'category', data: items.map((item) => item.name), axisLabel: { color: CHART_TEXT.primary, fontSize: 12 } },
    yAxis: { type: 'log', name: 'Người/km²', axisLabel, splitLine },
    series: [
      {
        type: 'boxplot',
        boxWidth: ['30%', '45%'],
        itemStyle: { color: '#dce9f8', borderColor: ANALYTICS_COLORS.primary, borderWidth: 2 },
        data: items.map((item) => [item.min, item.q1, item.median, item.q3, item.max]),
      },
    ],
  }
  return <Chart option={option} height={320} label="Phân bố mật độ dân số theo xã, phường" />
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
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${integer(value)} người` },
    xAxis: { type: 'value', axisLabel: { ...axisLabel, formatter: (v: number) => formatInteger(v) }, splitLine },
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.name), axisLabel: { color: CHART_TEXT.primary, fontSize: 11, width: 130, overflow: 'truncate' }, axisTick: { show: false } },
    series: [
      { name: 'Đã có chỗ ở', type: 'bar', stack: 'need', barMaxWidth: 16, itemStyle: { color: ANALYTICS_COLORS.primary, borderColor: CHART_SURFACE, borderWidth: 1 }, data: items.map((item) => Math.round(item.met)) },
      { name: 'Còn thiếu', type: 'bar', stack: 'need', barMaxWidth: 16, itemStyle: { color: ANALYTICS_COLORS.gap, borderColor: CHART_SURFACE, borderWidth: 1, borderRadius: [0, 4, 4, 0] }, data: items.map((item) => Math.round(item.gap)) },
    ],
  }
  return <Chart option={option} height={Math.max(220, items.length * 28 + 60)} label="Nhu cầu chỗ ở theo khu công nghiệp" />
}

export function GapLollipop({ items }: { items: { name: string; value: number }[] }) {
  const option: EChartsOption = {
    grid: { left: 8, right: 40, top: 8, bottom: 8, containLabel: true },
    tooltip: { trigger: 'item', formatter: (info) => `${(info as { name: string }).name}: ${integer((info as { value: number }).value)} người` },
    xAxis: { type: 'value', axisLabel: { ...axisLabel, formatter: (v: number) => formatInteger(v) }, splitLine },
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.name), axisLabel: { color: CHART_TEXT.primary, fontSize: 11 }, axisTick: { show: false } },
    series: [
      { type: 'bar', barWidth: 2, silent: true, itemStyle: { color: ANALYTICS_COLORS.gap }, data: items.map((item) => item.value) },
      {
        type: 'scatter',
        symbolSize: 12,
        itemStyle: { color: ANALYTICS_COLORS.gap, borderColor: CHART_SURFACE, borderWidth: 2 },
        label: { show: true, position: 'right', color: CHART_TEXT.primary, fontSize: 11, formatter: (info) => integer((info as { value: number }).value) },
        data: items.map((item) => ({ name: item.name, value: item.value })),
      },
    ],
  }
  return <Chart option={option} height={items.length * 30 + 30} label="Xã, phường thiếu chỗ ở nhiều nhất" />
}
