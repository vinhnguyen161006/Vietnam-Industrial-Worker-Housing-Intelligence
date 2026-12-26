import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import { formatDecimal, formatInteger } from '../../utils/format'
import { quantile } from '../../utils/stats'
import { echarts } from './echarts'
import { CHART_GRID, CHART_SURFACE, CHART_TEXT } from './theme'

const axisText = { color: CHART_TEXT.secondary, fontSize: 11 }
const splitLine = { lineStyle: { color: CHART_GRID } }

function Chart({ option, height, label, onClick }: { option: EChartsOption; height: number; label: string; onClick?: (event: { seriesIndex: number; dataIndex: number; data: unknown }) => void }) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore echarts={echarts} option={option} notMerge lazyUpdate style={{ height, width: '100%' }} onEvents={onClick ? { click: onClick } : undefined} />
    </div>
  )
}

function jitter(seed: string): number {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) | 0
  return ((Math.abs(hash) % 1000) / 1000 - 0.5) * 0.6
}

export interface SwarmGroup {
  key: string
  label: string
  color: string
  points: { id: string; label: string; value: number }[]
}

export function Beeswarm({ groups, ariaLabel, xName, log = false, unit = '', height, onSelect, format = formatInteger }: { groups: SwarmGroup[]; ariaLabel: string; xName: string; log?: boolean; unit?: string; height?: number; onSelect?: (id: string) => void; format?: (value: number) => string }) {
  const shown = groups.filter((group) => group.points.some((point) => point.value > 0 || !log))
  const usable = (group: SwarmGroup) => group.points.filter((point) => !log || point.value > 0)
  const option: EChartsOption = {
    animation: false,
    grid: { left: 8, right: 24, top: 16, bottom: 36, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (info: unknown) => {
        const item = info as { seriesName: string; data: { name?: string; value: number[] } }
        if (!item.data?.name) return `<strong>${item.seriesName}</strong><br>Trung vị: ${format(item.data.value[0])}${unit ? ` ${unit}` : ''}`
        return `<strong>${item.data.name}</strong><br>${item.seriesName}: ${format(item.data.value[0])}${unit ? ` ${unit}` : ''}`
      },
    },
    xAxis: { type: log ? 'log' : 'value', name: xName, nameLocation: 'middle', nameGap: 26, nameTextStyle: axisText, axisLine: { onZero: false }, axisLabel: { ...axisText, formatter: (value: number) => format(value) }, splitLine },
    yAxis: { type: 'value', min: -0.5, max: shown.length - 0.5, inverse: true, axisLabel: { ...axisText, color: CHART_TEXT.primary, customValues: shown.map((_, index) => index), formatter: (value: number) => shown[value]?.label ?? '' }, splitLine: { show: false }, axisTick: { show: false }, axisLine: { show: false } },
    series: shown.flatMap((group, index) => {
      const points = usable(group)
      const sorted = points.map((point) => point.value).sort((a, b) => a - b)
      return [
        {
          type: 'scatter' as const,
          name: group.label,
          symbolSize: 9,
          itemStyle: { color: group.color, opacity: 0.78, borderColor: CHART_SURFACE, borderWidth: 1 },
          emphasis: { scale: 1.6 },
          data: points.map((point) => ({ name: point.label, id: point.id, value: [point.value, index + jitter(point.id)] })),
        },
        {
          type: 'scatter' as const,
          name: group.label,
          symbol: 'rect',
          symbolSize: [3, 26],
          itemStyle: { color: CHART_TEXT.primary },
          z: 5,
          data: sorted.length ? [{ value: [quantile(sorted, 0.5), index] }] : [],
        },
      ]
    }),
  }
  return (
    <Chart
      option={option}
      height={height ?? Math.max(180, shown.length * 46 + 60)}
      label={ariaLabel}
      onClick={onSelect ? (event) => { const datum = event.data as { id?: string }; if (datum?.id) onSelect(datum.id) } : undefined}
    />
  )
}

export interface DumbbellRow {
  id: string
  label: string
  left: number
  right: number
}

export function Dumbbell({ rows, ariaLabel, leftName, rightName, leftColor = '#1d3a63', rightColor = '#d97706', unit = '', height, onSelect }: { rows: DumbbellRow[]; ariaLabel: string; leftName: string; rightName: string; leftColor?: string; rightColor?: string; unit?: string; height?: number; onSelect?: (id: string) => void }) {
  const labels = rows.map((row) => row.label)
  const suffix = unit ? ` ${unit}` : ''
  const option: EChartsOption = {
    animation: false,
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: CHART_TEXT.primary, fontSize: 11 }, data: [leftName, rightName] },
    grid: { left: 8, right: 24, top: 30, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (info: unknown) => {
        const index = (info as { dataIndex: number }[])[0]?.dataIndex ?? 0
        const row = rows[index]
        const gap = row.left > 0 ? ((row.right - row.left) / row.left) * 100 : 0
        return `<strong>${row.label}</strong><br>${leftName}: ${formatInteger(row.left)}${suffix}<br>${rightName}: ${formatInteger(row.right)}${suffix}<br>Chênh lệch: ${gap > 0 ? '+' : ''}${formatDecimal(gap)}%`
      },
    },
    xAxis: { type: 'value', axisLabel: { ...axisText, formatter: (value: number) => formatInteger(value) }, splitLine },
    yAxis: { type: 'category', data: labels, inverse: true, axisLabel: { ...axisText, color: CHART_TEXT.primary }, axisTick: { show: false } },
    series: [
      { type: 'bar', stack: 'gap', silent: true, data: rows.map((row) => Math.min(row.left, row.right)), itemStyle: { color: 'transparent' }, barWidth: 2 },
      { type: 'bar', stack: 'gap', silent: true, data: rows.map((row) => Math.abs(row.right - row.left)), itemStyle: { color: '#cbd5e1' }, barWidth: 2 },
      { type: 'scatter', name: leftName, data: rows.map((row) => row.left), symbolSize: 10, itemStyle: { color: leftColor, borderColor: CHART_SURFACE, borderWidth: 2 }, z: 4 },
      { type: 'scatter', name: rightName, data: rows.map((row) => row.right), symbolSize: 10, itemStyle: { color: rightColor, borderColor: CHART_SURFACE, borderWidth: 2 }, z: 4 },
    ],
  }
  return <Chart option={option} height={height ?? rows.length * 24 + 60} label={ariaLabel} onClick={onSelect ? (event) => event.seriesIndex >= 2 && onSelect(rows[event.dataIndex].id) : undefined} />
}

export interface WaffleItem {
  id: string
  label: string
  value: number
  color: string
}

function largestRemainder(items: WaffleItem[], cells: number): number[] {
  const total = items.reduce((sum, item) => sum + item.value, 0)
  if (total <= 0) return items.map(() => 0)
  const raw = items.map((item) => (item.value / total) * cells)
  const floors = raw.map(Math.floor)
  let left = cells - floors.reduce((sum, value) => sum + value, 0)
  const order = raw.map((value, index) => ({ index, rest: value - floors[index] })).sort((a, b) => b.rest - a.rest)
  for (const entry of order) {
    if (left <= 0) break
    floors[entry.index] += 1
    left -= 1
  }
  return floors
}

export function Waffle({ items, ariaLabel, unit = '', onSelect }: { items: WaffleItem[]; ariaLabel: string; unit?: string; onSelect?: (id: string) => void }) {
  const sorted = [...items].filter((item) => item.value > 0).sort((a, b) => b.value - a.value)
  const total = sorted.reduce((sum, item) => sum + item.value, 0)
  const counts = largestRemainder(sorted, 100)
  const cells = sorted.flatMap((item, index) => Array.from({ length: counts[index] }, () => item))
  return (
    <div role="img" aria-label={ariaLabel} className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div className="grid w-full max-w-[260px] shrink-0 grid-cols-10 gap-[3px]">
        {cells.map((item, index) => (
          <button
            key={index}
            type="button"
            title={`${item.label}: ${formatInteger(item.value)}${unit ? ` ${unit}` : ''} (${formatDecimal((item.value / total) * 100)}%)`}
            aria-label={`${item.label}, ô ${index + 1}`}
            onClick={onSelect ? () => onSelect(item.id) : undefined}
            className="aspect-square rounded-[3px] transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink-900"
            style={{ backgroundColor: item.color }}
          />
        ))}
      </div>
      <ul className="grid flex-1 grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {sorted.map((item, index) => (
          <li key={item.id} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
            <span className="min-w-0 break-words text-ink-700">{item.label}</span>
            <span className="ml-auto tabular-nums text-ink-900">{counts[index]}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface SankeyLink {
  source: string
  target: string
  value: number
}

export function SankeyChart({ nodes, links, ariaLabel, unit = '', height = 420, onSelect }: { nodes: { name: string; color: string }[]; links: SankeyLink[]; ariaLabel: string; unit?: string; height?: number; onSelect?: (name: string) => void }) {
  const suffix = unit ? ` ${unit}` : ''
  const option: EChartsOption = {
    animation: false,
    tooltip: {
      trigger: 'item',
      formatter: (info: unknown) => {
        const item = info as { dataType: string; name: string; value: number; data: { source?: string; target?: string } }
        if (item.dataType === 'edge') return `${item.data.source} → ${item.data.target}<br><strong>${formatInteger(item.value)}${suffix}</strong>`
        return `<strong>${item.name}</strong><br>${formatInteger(item.value)}${suffix}`
      },
    },
    series: [
      {
        type: 'sankey',
        left: 8,
        right: 150,
        top: 8,
        bottom: 8,
        nodeWidth: 12,
        nodeGap: 8,
        emphasis: { focus: 'adjacency' },
        label: { color: CHART_TEXT.primary, fontSize: 11 },
        lineStyle: { color: 'gradient', opacity: 0.35, curveness: 0.5 },
        data: nodes.map((node) => ({ name: node.name, itemStyle: { color: node.color, borderColor: node.color } })),
        links,
      },
    ],
  }
  return <Chart option={option} height={height} label={ariaLabel} onClick={onSelect ? (event) => { const datum = event.data as { name?: string; source?: string }; if (datum?.name && !datum.source) onSelect(datum.name) } : undefined} />
}
