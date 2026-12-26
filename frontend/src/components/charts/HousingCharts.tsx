import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import type { CriterionKey, ScoredCommune } from '../../types/scoring'
import { formatDecimal, formatInteger } from '../../utils/format'
import { CRITERION_ORDER, CRITERION_SHORT } from '../../utils/labels'
import { echarts } from './echarts'
import { CHART_GRID, CHART_SURFACE, CHART_TEXT, CRITERION_COLORS } from './theme'

export const HOUSING_COLORS = {
  primary: '#257de0',
  gap: '#f47230',
  heatHigh: '#0b4ea2',
} as const

const axisLabel = { color: CHART_TEXT.secondary, fontSize: 11, formatter: (value: number) => formatInteger(value) }
const categoryLabel = { color: CHART_TEXT.primary, fontSize: 11 }
const splitLine = { lineStyle: { color: CHART_GRID } }
const integer = (value: unknown) => formatInteger(Number(value))

function Chart({ option, height, label }: { option: EChartsOption; height: number; label: string }) {
  return (
    <div role="img" aria-label={label}>
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        notMerge
        lazyUpdate
        style={{ height }}
      />
    </div>
  )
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
    series: [{ type: 'bar', barCategoryGap: '12%', itemStyle: { color: HOUSING_COLORS.heatHigh, borderRadius: [3, 3, 0, 0] }, data: counts }],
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
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.name), axisLabel: { ...categoryLabel, width: 150, lineHeight: 13, overflow: 'break' }, axisTick: { show: false } },
    series: [
      { name: 'Nhà ở xã hội', type: 'bar', stack: 'need', barMaxWidth: 16, itemStyle: { color: HOUSING_COLORS.primary, borderColor: CHART_SURFACE, borderWidth: 1 }, data: items.map((item) => Math.round(item.met)) },
      { name: 'Thiếu nhà ở xã hội', type: 'bar', stack: 'need', barMaxWidth: 16, itemStyle: { color: HOUSING_COLORS.gap, borderColor: CHART_SURFACE, borderWidth: 1, borderRadius: [0, 4, 4, 0] }, data: items.map((item) => Math.round(item.gap)) },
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
      { type: 'bar', barWidth: 2, silent: true, itemStyle: { color: HOUSING_COLORS.gap }, data: items.map((item) => item.value) },
      {
        type: 'scatter',
        symbolSize: 12,
        itemStyle: { color: HOUSING_COLORS.gap, borderColor: CHART_SURFACE, borderWidth: 2 },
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
    yAxis: { type: 'category', inverse: true, data: items.map((item) => item.commune_name), axisLabel: { ...categoryLabel, width: 140, lineHeight: 13, overflow: 'break' }, axisTick: { show: false } },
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
