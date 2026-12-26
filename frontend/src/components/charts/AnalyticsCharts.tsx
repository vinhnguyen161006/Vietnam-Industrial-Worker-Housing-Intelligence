import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import { formatDecimal, formatInteger } from '../../utils/format'
import { boxStats } from '../../utils/stats'
import type { BarDatum } from './BarList'
import { echarts } from './echarts'
import { CHART_GRID, CHART_TEXT } from './theme'

const axisText = { color: CHART_TEXT.secondary, fontSize: 11 }
const splitLine = { lineStyle: { color: CHART_GRID } }

function Chart({ option, height, label, onClick }: { option: EChartsOption; height: number; label: string; onClick?: (event: { dataIndex: number; seriesIndex: number; data: unknown }) => void }) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore echarts={echarts} option={option} notMerge lazyUpdate style={{ height, width: '100%' }} onEvents={onClick ? { click: onClick } : undefined} />
    </div>
  )
}

const TREEMAP_MAX = 24
const TREEMAP_CHAR = 7.8
const TREEMAP_LINE = 15

function fitsTile(text: string, width: number, height: number): boolean {
  const perLine = Math.floor((width - 10) / TREEMAP_CHAR)
  let lines = 0
  for (const part of text.split('\n')) {
    let used = 0
    lines += 1
    for (const word of part.split(' ')) {
      if (word.length > perLine) return false
      if (used > 0 && used + 1 + word.length > perLine) {
        lines += 1
        used = word.length
      } else used += (used > 0 ? 1 : 0) + word.length
    }
  }
  return lines * TREEMAP_LINE <= height - 6
}

export function Treemap({ data: input, ariaLabel, height = 320, onSelect, unit = '' }: { data: BarDatum[]; ariaLabel: string; height?: number; onSelect?: (datum: BarDatum) => void; unit?: string }) {
  const sorted = [...input].sort((a, b) => b.value - a.value)
  const rest = sorted.slice(TREEMAP_MAX)
  const data = rest.length > 0 ? [...sorted.slice(0, TREEMAP_MAX), { label: `${rest.length} đơn vị khác`, value: rest.reduce((sum, item) => sum + item.value, 0), color: '#94a3b8' }] : sorted
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const option: EChartsOption = {
    animation: false,
    tooltip: {
      formatter: (info: unknown) => {
        const item = info as { name: string; value: number }
        return `<strong>${item.name}</strong><br>${formatInteger(item.value)}${unit ? ` ${unit}` : ''} · ${formatDecimal(total ? (item.value / total) * 100 : 0)}%`
      },
    },
    series: [
      {
        type: 'treemap',
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        width: '100%',
        height: '100%',
        top: 0,
        left: 0,
        itemStyle: { borderColor: '#ffffff', borderWidth: 2, gapWidth: 2 },
        labelLayout: (info) => (fitsTile(info.text ?? '', info.rect.width, info.rect.height) ? {} : { x: -9999, y: -9999 }),
        label: { show: true, color: '#ffffff', fontSize: 12, lineHeight: 15, padding: [2, 1], overflow: 'break', formatter: (info: { name: string; value: unknown }) => `${info.name}\n${formatDecimal(total ? (Number(info.value) / total) * 100 : 0)}%` },
        data: data.map((item) => ({ name: item.label, value: item.value, itemStyle: { color: item.color } })),
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} onClick={onSelect ? (event) => { const hit = input.find((item) => item.label === (event.data as { name?: string } | undefined)?.name); if (hit) onSelect(hit) } : undefined} />
}

export function ColumnChart({ labels, values, ariaLabel, color = '#1d3a63', height = 240, xName, yName = 'Số xã, phường', onSelect }: { labels: string[]; values: number[]; ariaLabel: string; color?: string; height?: number; xName?: string; yName?: string; onSelect?: (index: number) => void }) {
  const option: EChartsOption = {
    animation: false,
    grid: { left: 8, right: 16, top: 28, bottom: xName ? 28 : 8, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => formatInteger(Number(value)) },
    xAxis: { type: 'category', data: labels, name: xName, nameLocation: 'middle', nameGap: 28, nameTextStyle: axisText, axisLabel: { ...axisText, interval: 0, rotate: labels.length > 8 ? 30 : 0 }, axisTick: { show: false } },
    yAxis: { type: 'value', name: yName, nameTextStyle: { ...axisText, align: 'left' }, minInterval: 1, axisLabel: axisText, splitLine },
    series: [{ type: 'bar', data: values, barCategoryGap: '12%', itemStyle: { color, borderRadius: [3, 3, 0, 0] }, label: { show: true, position: 'top', color: CHART_TEXT.secondary, fontSize: 11 } }],
  }
  return <Chart option={option} height={height} label={ariaLabel} onClick={onSelect ? (event) => onSelect(event.dataIndex) : undefined} />
}

export interface ScatterPoint {
  id: string
  label: string
  x: number
  y: number
  group: string
}

export function ScatterPlot({
  points,
  groups,
  ariaLabel,
  xName,
  yName,
  logX = false,
  logY = false,
  height = 360,
  selected,
  onSelect,
  formatX = formatDecimal,
  formatY = formatInteger,
}: {
  points: ScatterPoint[]
  groups: { key: string; label: string; color: string }[]
  ariaLabel: string
  xName: string
  yName: string
  logX?: boolean
  logY?: boolean
  height?: number
  selected?: string | null
  onSelect?: (id: string) => void
  formatX?: (value: number) => string
  formatY?: (value: number) => string
}) {
  const usable = points.filter((point) => (!logX || point.x > 0) && (!logY || point.y > 0))
  const series = groups.map((group) => ({
    type: 'scatter' as const,
    name: group.label,
    symbolSize: (value: number[]) => (value[3] ? 16 : 9),
    itemStyle: { color: group.color, opacity: 0.8, borderColor: '#ffffff', borderWidth: 1 },
    data: usable.filter((point) => point.group === group.key).map((point) => [point.x, point.y, point.label, point.id === selected ? 1 : 0, point.id]),
  }))
  const option: EChartsOption = {
    animation: false,
    grid: { left: 12, right: 24, top: 36, bottom: 36, containLabel: true },
    legend: { top: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: {
      trigger: 'item',
      formatter: (info: unknown) => {
        const value = (info as { value: [number, number, string] }).value
        return `<strong>${value[2]}</strong><br>${xName}: ${formatX(value[0])}<br>${yName}: ${formatY(value[1])}`
      },
    },
    xAxis: { type: logX ? 'log' : 'value', name: xName, nameLocation: 'middle', nameGap: 26, nameTextStyle: axisText, axisLabel: { ...axisText, formatter: (value: number) => formatX(value) }, splitLine },
    yAxis: { type: logY ? 'log' : 'value', name: yName, nameTextStyle: { ...axisText, align: 'left' }, axisLabel: { ...axisText, formatter: (value: number) => formatY(value) }, splitLine },
    series,
  }
  return <Chart option={option} height={height} label={ariaLabel} onClick={onSelect ? (event) => onSelect(String((event.data as unknown[])[4])) : undefined} />
}

export function BoxPlot({ groups, ariaLabel, yName, log = false, height = 260 }: { groups: { label: string; values: number[]; color: string }[]; ariaLabel: string; yName: string; log?: boolean; height?: number }) {
  const usable = groups.filter((group) => group.values.length > 0)
  const option: EChartsOption = {
    animation: false,
    grid: { left: 12, right: 16, top: 28, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (info: unknown) => {
        const item = info as { name: string; value: number[] }
        const [, min, q1, median, q3, max] = item.value
        return `<strong>${item.name}</strong><br>Thấp nhất: ${formatDecimal(min)}<br>Tứ phân vị 1: ${formatDecimal(q1)}<br>Trung vị: ${formatDecimal(median)}<br>Tứ phân vị 3: ${formatDecimal(q3)}<br>Cao nhất: ${formatDecimal(max)}`
      },
    },
    xAxis: { type: 'category', data: usable.map((group) => group.label), axisLabel: { color: CHART_TEXT.primary }, axisTick: { show: false } },
    yAxis: { type: log ? 'log' : 'value', name: yName, nameTextStyle: { ...axisText, align: 'left' }, axisLabel: { ...axisText, formatter: (value: number) => (value < 1 ? formatDecimal(value) : formatInteger(value)) }, splitLine },
    series: [
      {
        type: 'boxplot',
        boxWidth: [24, 56],
        data: usable.map((group) => ({ value: boxStats(log ? group.values.filter((value) => value > 0) : group.values), itemStyle: { color: `${group.color}22`, borderColor: group.color, borderWidth: 1.5 } })),
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}

export function HeatMatrix({ rows, columns, values, ariaLabel, height, formatValue = formatDecimal, onSelectRow }: { rows: string[]; columns: string[]; values: number[][]; ariaLabel: string; height?: number; formatValue?: (value: number) => string; onSelectRow?: (index: number) => void }) {
  const flat = values.flatMap((row, y) => row.map((value, x) => [x, y, value]))
  const max = Math.max(0, ...values.flat())
  const option: EChartsOption = {
    animation: false,
    grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
    tooltip: { formatter: (info: unknown) => { const value = (info as { value: number[] }).value; return `<strong>${rows[value[1]]}</strong><br>${columns[value[0]]}: ${formatValue(value[2])}` } },
    xAxis: { type: 'category', data: columns, axisLabel: { ...axisText, interval: 0, rotate: columns.length > 4 ? 35 : 0 }, axisTick: { show: false }, splitArea: { show: false } },
    yAxis: { type: 'category', data: rows, inverse: true, axisLabel: { color: CHART_TEXT.primary, fontSize: 11, width: 140, lineHeight: 13, overflow: 'break' }, axisTick: { show: false } },
    visualMap: { show: false, min: 0, max: max || 1, inRange: { color: ['#f1f5fb', '#9ec5f0', '#1d4ed8'] } },
    series: [{ type: 'heatmap', data: flat.map((value) => ({ value, label: { color: value[2] > max * 0.55 ? '#ffffff' : CHART_TEXT.primary } })), itemStyle: { borderColor: '#ffffff', borderWidth: 2 }, label: { show: columns.length <= 10, fontSize: 10, color: CHART_TEXT.primary, formatter: (info: unknown) => formatValue((info as { value: number[] }).value[2]) } }],
  }
  return <Chart option={option} height={height ?? Math.max(200, rows.length * 26 + (columns.length > 4 ? 90 : 40))} label={ariaLabel} onClick={onSelectRow ? (event) => onSelectRow((event.data as number[])[1]) : undefined} />
}

export function MultiRadar({ indicators, series, ariaLabel, height = 320 }: { indicators: string[]; series: { name: string; color: string; values: number[] }[]; ariaLabel: string; height?: number }) {
  const option: EChartsOption = {
    animation: false,
    legend: { bottom: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: { trigger: 'item' },
    radar: {
      radius: '62%',
      center: ['50%', '46%'],
      indicator: indicators.map((name) => ({ name, max: 100 })),
      axisName: { color: CHART_TEXT.secondary, fontSize: 11 },
      splitLine: { lineStyle: { color: CHART_GRID } },
      splitArea: { show: false },
      axisLine: { lineStyle: { color: CHART_GRID } },
    },
    series: [
      {
        type: 'radar',
        symbolSize: 4,
        data: series.map((item) => ({ name: item.name, value: item.values.map((value) => Math.round(value)), lineStyle: { color: item.color, width: 2 }, itemStyle: { color: item.color }, areaStyle: { color: item.color, opacity: 0.08 } })),
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}

export function StackedBars({ categories, series, ariaLabel, unit = '', onSelect }: { categories: string[]; series: { name: string; color: string; values: number[] }[]; ariaLabel: string; unit?: string; onSelect?: (index: number) => void }) {
  const reversed = [...categories].reverse()
  const option: EChartsOption = {
    animation: false,
    grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
    legend: { top: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${formatDecimal(Number(value))}${unit ? ` ${unit}` : ''}` },
    xAxis: { type: 'value', axisLabel: axisText, splitLine },
    yAxis: { type: 'category', data: reversed, axisLabel: { color: CHART_TEXT.primary, width: 140, lineHeight: 13, overflow: 'break' }, axisTick: { show: false } },
    series: series.map((item) => ({ type: 'bar' as const, name: item.name, stack: 'total', barMaxWidth: 18, itemStyle: { color: item.color }, data: [...item.values].reverse() })),
  }
  return <Chart option={option} height={Math.max(180, categories.length * 28 + 48)} label={ariaLabel} onClick={onSelect ? (event) => onSelect(categories.length - 1 - event.dataIndex) : undefined} />
}
