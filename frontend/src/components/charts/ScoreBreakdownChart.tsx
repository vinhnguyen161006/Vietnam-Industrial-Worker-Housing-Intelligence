import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import { echarts } from './echarts'
import { CHART_GRID, CHART_SERIES, CHART_SURFACE, CHART_TEXT } from './theme'

const formatPoints = (value: number) => value.toFixed(1)

const POPULATION_COLOR = CHART_SERIES.population
const DENSITY_COLOR = CHART_SERIES.density
const TEXT_PRIMARY = CHART_TEXT.primary
const TEXT_SECONDARY = CHART_TEXT.secondary
const GRID_COLOR = CHART_GRID
const SURFACE = CHART_SURFACE

export interface BreakdownDatum {
  code: string
  name: string
  populationContribution: number | null
  densityContribution: number | null
}

interface ScoreBreakdownChartProps {
  items: BreakdownDatum[]
  populationLabel: string
  densityLabel: string
  height?: number
  onSelect?: (code: string) => void
}

export default function ScoreBreakdownChart({
  items,
  populationLabel,
  densityLabel,
  height = 240,
  onSelect,
}: ScoreBreakdownChartProps) {
  const option: EChartsOption = {
    grid: { left: 8, right: 24, top: 40, bottom: 8, containLabel: true },
    legend: { top: 0, textStyle: { color: TEXT_PRIMARY } },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (value) => formatPoints(Number(value)),
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: 100,
      splitNumber: 5,
      axisLabel: { color: TEXT_SECONDARY },
      splitLine: { lineStyle: { color: GRID_COLOR } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: items.map((item) => item.name),
      axisLabel: { color: TEXT_PRIMARY },
      axisTick: { show: false },
    },
    series: [
      {
        name: populationLabel,
        type: 'bar',
        stack: 'score',
        barMaxWidth: 22,
        data: items.map((item) => item.populationContribution ?? 0),
        itemStyle: { color: POPULATION_COLOR, borderColor: SURFACE, borderWidth: 2 },
        label: { show: true, position: 'inside', color: SURFACE, fontSize: 11, formatter: (params) => formatPoints(Number(params.value)) },
      },
      {
        name: densityLabel,
        type: 'bar',
        stack: 'score',
        barMaxWidth: 22,
        data: items.map((item) => item.densityContribution ?? 0),
        itemStyle: { color: DENSITY_COLOR, borderColor: SURFACE, borderWidth: 2 },
        label: { show: true, position: 'inside', color: TEXT_PRIMARY, fontSize: 11, formatter: (params) => formatPoints(Number(params.value)) },
      },
    ],
  }

  return (
    <div role="img" aria-label="Score breakdown by province">
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        notMerge
        lazyUpdate
        style={{ height }}
        onEvents={{
          click: (params: { dataIndex: number }) => {
            const item = items[params.dataIndex]
            if (item && onSelect) onSelect(item.code)
          },
        }}
      />
    </div>
  )
}
