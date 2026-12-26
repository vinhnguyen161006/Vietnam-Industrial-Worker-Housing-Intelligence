import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import { formatDecimal, formatInteger } from '../../utils/format'
import { gini, lorenzPoints } from '../../utils/stats'
import type { BarDatum } from './BarList'
import { echarts } from './echarts'
import { CHART_GRID, CHART_TEXT } from './theme'

const axisText = { color: CHART_TEXT.secondary, fontSize: 11 }
const splitLine = { lineStyle: { color: CHART_GRID } }

function Chart({ option, height, label, onClick }: { option: EChartsOption; height: number; label: string; onClick?: (event: { dataIndex: number; seriesIndex: number; name: string; data: unknown }) => void }) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore echarts={echarts} option={option} notMerge lazyUpdate style={{ height, width: '100%' }} onEvents={onClick ? { click: onClick } : undefined} />
    </div>
  )
}

export function ParetoChart({ items, ariaLabel, color = '#1d3a63', unit = '', height = 280, onSelect }: { items: BarDatum[]; ariaLabel: string; color?: string; unit?: string; height?: number; onSelect?: (datum: BarDatum) => void }) {
  const sorted = [...items].sort((a, b) => b.value - a.value)
  const total = sorted.reduce((sum, item) => sum + item.value, 0)
  let running = 0
  const cumulative = sorted.map((item) => {
    running += item.value
    return total ? Math.round((running / total) * 1000) / 10 : 0
  })
  const option: EChartsOption = {
    animation: false,
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      formatter: (info: unknown) => {
        const list = info as { dataIndex: number }[]
        const index = list[0]?.dataIndex ?? 0
        return `<strong>${sorted[index]?.label}</strong><br>${formatInteger(sorted[index]?.value)}${unit ? ` ${unit}` : ''}<br>Cộng dồn: ${formatDecimal(cumulative[index])}%`
      },
    },
    xAxis: { type: 'category', data: sorted.map((item) => item.label), axisLabel: { show: false }, axisTick: { show: false } },
    yAxis: [
      { type: 'value', axisLabel: { ...axisText, formatter: (value: number) => formatInteger(value) }, splitLine },
      { type: 'value', max: 100, axisLabel: { ...axisText, formatter: '{value}%' }, splitLine: { show: false } },
    ],
    series: [
      { type: 'bar', data: sorted.map((item) => item.value), itemStyle: { color }, barCategoryGap: '20%' },
      {
        type: 'line',
        yAxisIndex: 1,
        data: cumulative,
        symbol: 'none',
        smooth: true,
        lineStyle: { color: '#f59e0b', width: 2 },
        markLine: { silent: true, symbol: 'none', lineStyle: { color: '#94a3b8', type: 'dashed' }, label: { formatter: '80%', position: 'insideStartTop', color: CHART_TEXT.secondary }, data: [{ yAxis: 80 }] },
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} onClick={onSelect ? (event) => event.seriesIndex === 0 && onSelect(sorted[event.dataIndex]) : undefined} />
}

export function LorenzCurve({ values, ariaLabel, color = '#1d3a63', height = 260, xName = 'Tỷ lệ xã, phường (%)', yName = 'Tỷ lệ cộng dồn (%)' }: { values: number[]; ariaLabel: string; color?: string; height?: number; xName?: string; yName?: string }) {
  const points = lorenzPoints(values)
  const option: EChartsOption = {
    animation: false,
    grid: { left: 8, right: 16, top: 24, bottom: 28, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (value) => `${formatDecimal(Number(value))}%` },
    xAxis: { type: 'value', min: 0, max: 100, name: xName, nameLocation: 'middle', nameGap: 24, nameTextStyle: axisText, axisLabel: axisText, splitLine },
    yAxis: { type: 'value', min: 0, max: 100, name: yName, nameTextStyle: { ...axisText, align: 'left' }, axisLabel: axisText, splitLine },
    series: [
      { type: 'line', name: 'Phân bố đều', data: [[0, 0], [100, 100]], symbol: 'none', lineStyle: { color: '#cbd5e1', type: 'dashed' } },
      { type: 'line', name: 'Thực tế', data: points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]), symbol: 'none', lineStyle: { color, width: 2 }, areaStyle: { color, opacity: 0.08 } },
    ],
  }
  return <Chart option={option} height={height} label={`${ariaLabel}. Hệ số Gini ${formatDecimal(Math.round(gini(values) * 100) / 100)}`} />
}

export function RoseChart({ data, ariaLabel, height = 300, onSelect, unit = '' }: { data: BarDatum[]; ariaLabel: string; height?: number; onSelect?: (datum: BarDatum) => void; unit?: string }) {
  const option: EChartsOption = {
    animation: false,
    tooltip: { trigger: 'item', valueFormatter: (value) => `${formatInteger(Number(value))}${unit ? ` ${unit}` : ''}` },
    series: [
      {
        type: 'pie',
        roseType: 'radius',
        radius: ['12%', '72%'],
        center: ['50%', '50%'],
        itemStyle: { borderColor: '#ffffff', borderWidth: 2, borderRadius: 4 },
        label: { color: CHART_TEXT.primary, fontSize: 11 },
        data: data.map((item) => ({ name: item.label, value: item.value, itemStyle: { color: item.color } })),
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} onClick={onSelect ? (event) => onSelect(data[event.dataIndex]) : undefined} />
}

export interface SunburstNode {
  name: string
  color?: string
  value?: number
  children?: SunburstNode[]
}

export function Sunburst({ data, ariaLabel, height = 360, unit = '' }: { data: SunburstNode[]; ariaLabel: string; height?: number; unit?: string }) {
  const option: EChartsOption = {
    animation: false,
    tooltip: { trigger: 'item', formatter: (info: unknown) => { const item = info as { name: string; value: number }; return `<strong>${item.name}</strong><br>${formatInteger(item.value)}${unit ? ` ${unit}` : ''}` } },
    series: [
      {
        type: 'sunburst',
        radius: ['14%', '92%'],
        nodeClick: 'rootToNode',
        sort: undefined,
        itemStyle: { borderColor: '#ffffff', borderWidth: 1.5 },
        label: { fontSize: 10, color: '#ffffff', minAngle: 22 },
        levels: [{}, { r0: '14%', r: '50%', label: { rotate: 'radial', minAngle: 30, lineHeight: 13, overflow: 'break', width: 90 } }, { r0: '50%', r: '92%', itemStyle: { opacity: 0.75 }, label: { align: 'right', fontSize: 9 } }],
        data: data.map((node) => ({ name: node.name, itemStyle: { color: node.color }, children: node.children?.map((child) => ({ name: child.name, value: child.value, itemStyle: { color: node.color } })) })),
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}

export function SlopeChart({ items, leftName, rightName, ariaLabel, inverse = false, height = 360, format = formatInteger }: { items: { label: string; left: number; right: number; color?: string }[]; leftName: string; rightName: string; ariaLabel: string; inverse?: boolean; height?: number; format?: (value: number) => string }) {
  const option: EChartsOption = {
    animation: false,
    grid: { left: 130, right: 130, top: 28, bottom: 8 },
    tooltip: { trigger: 'item', formatter: (info: unknown) => { const item = info as { seriesName: string; dataIndex: number; value: number }; return `<strong>${item.seriesName}</strong><br>${item.dataIndex === 0 ? leftName : rightName}: ${format(item.value)}` } },
    xAxis: { type: 'category', data: [leftName, rightName], position: 'top', axisLabel: { color: CHART_TEXT.primary, fontWeight: 600 }, axisTick: { show: false }, axisLine: { show: false }, boundaryGap: false },
    yAxis: { type: 'value', inverse, show: false, min: 'dataMin', max: 'dataMax' },
    series: items.map((item) => ({
      type: 'line' as const,
      name: item.label,
      data: [item.left, item.right],
      symbolSize: 7,
      lineStyle: { color: item.color ?? (item.right === item.left ? '#94a3b8' : (inverse ? item.right < item.left : item.right > item.left) ? '#0d9488' : '#ea580c'), width: 1.5 },
      itemStyle: { color: item.color ?? '#475569' },
      endLabel: { show: true, formatter: `${format(item.right)} · ${item.label}`, color: CHART_TEXT.secondary, fontSize: 10 },
      label: { show: true, position: 'left', formatter: (point: { dataIndex: number }) => (point.dataIndex === 0 ? `${item.label} · ${format(item.left)}` : ''), color: CHART_TEXT.secondary, fontSize: 10 },
    })),
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}

export function ParallelChart({ dimensions, series, ariaLabel, height = 370 }: { dimensions: { name: string; log?: boolean; inverse?: boolean }[]; series: { name: string; color: string; rows: number[][] }[]; ariaLabel: string; height?: number }) {
  const option: EChartsOption = {
    animation: false,
    legend: { bottom: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: { trigger: 'item' },
    parallel: { left: 48, right: 64, top: 36, bottom: 76 },
    parallelAxis: dimensions.map((dimension, index) => ({
      dim: index,
      name: dimension.name,
      type: dimension.log ? 'log' : 'value',
      inverse: dimension.inverse,
      nameTextStyle: { color: CHART_TEXT.primary, fontSize: 11 },
      axisLabel: { ...axisText, formatter: (value: number) => formatInteger(value) },
    })),
    series: series.map((item) => ({ type: 'parallel' as const, name: item.name, data: item.rows, lineStyle: { color: item.color, width: 1, opacity: 0.45 } })),
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}

export function LineChart({ series, ariaLabel, xName, yName, height = 260, logX = false, area = false, formatX = formatInteger, formatY = formatDecimal }: { series: { name: string; color: string; points: [number, number][] }[]; ariaLabel: string; xName: string; yName: string; height?: number; logX?: boolean; area?: boolean; formatX?: (value: number) => string; formatY?: (value: number) => string }) {
  const option: EChartsOption = {
    animation: false,
    grid: { left: 8, right: 16, top: series.length > 1 ? 36 : 24, bottom: 28, containLabel: true },
    legend: series.length > 1 ? { top: 0, textStyle: { color: CHART_TEXT.primary } } : undefined,
    tooltip: { trigger: 'axis', axisPointer: { type: 'line' }, valueFormatter: (value) => formatY(Number(value)) },
    xAxis: { type: logX ? 'log' : 'value', name: xName, nameLocation: 'middle', nameGap: 24, nameTextStyle: axisText, axisLabel: { ...axisText, formatter: (value: number) => formatX(value) }, splitLine, min: 'dataMin' },
    yAxis: { type: 'value', name: yName, nameTextStyle: { ...axisText, align: 'left' }, axisLabel: { ...axisText, formatter: (value: number) => formatY(value) }, splitLine },
    series: series.map((item) => ({ type: 'line' as const, name: item.name, data: item.points, symbol: item.points.length > 20 ? 'none' : 'circle', symbolSize: 6, lineStyle: { color: item.color, width: 2 }, itemStyle: { color: item.color }, areaStyle: area ? { color: item.color, opacity: 0.1 } : undefined })),
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}

export function Funnel({ data, ariaLabel, height = 260, unit = '' }: { data: BarDatum[]; ariaLabel: string; height?: number; unit?: string }) {
  const first = data[0]?.value ?? 0
  const option: EChartsOption = {
    animation: false,
    tooltip: { trigger: 'item', formatter: (info: unknown) => { const item = info as { name: string; value: number }; return `<strong>${item.name}</strong><br>≈${formatInteger(item.value)}${unit ? ` ${unit}` : ''} · ${formatDecimal(first ? Math.round((item.value / first) * 1000) / 10 : 0)}%` } },
    series: [
      {
        type: 'funnel',
        sort: 'none',
        left: '8%',
        width: '84%',
        top: 8,
        bottom: 8,
        minSize: '18%',
        gap: 3,
        label: { position: 'inside', color: '#ffffff', fontSize: 12, formatter: (info: { name: string; value: unknown }) => `${info.name}\n≈${formatInteger(Number(info.value))}` },
        itemStyle: { borderColor: '#ffffff', borderWidth: 1 },
        data: data.map((item) => ({ name: item.label, value: item.value, itemStyle: { color: item.color } })),
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}

export function Gauge({ value, ariaLabel, label, color = '#257de0', height = 220 }: { value: number; ariaLabel: string; label: string; color?: string; height?: number }) {
  const option: EChartsOption = {
    animation: false,
    series: [
      {
        type: 'gauge',
        min: 0,
        max: 100,
        startAngle: 210,
        endAngle: -30,
        radius: '92%',
        progress: { show: true, width: 14, itemStyle: { color } },
        axisLine: { lineStyle: { width: 14, color: [[1, '#e8edf5']] } },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        pointer: { show: false },
        anchor: { show: false },
        title: { offsetCenter: [0, '30%'], color: CHART_TEXT.secondary, fontSize: 12 },
        detail: { offsetCenter: [0, '-5%'], fontSize: 28, fontWeight: 600, color: CHART_TEXT.primary, formatter: (number: number) => `${formatDecimal(Math.round(number * 10) / 10)}%` },
        data: [{ value: Math.round(value * 10) / 10, name: label }],
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} />
}
