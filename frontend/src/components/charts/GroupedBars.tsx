import ReactEChartsCore from 'echarts-for-react/lib/core'

import { formatDecimal } from '../../utils/format'
import { CHART_GRID, CHART_TEXT } from './theme'
import { echarts } from './echarts'

interface Series {
  name: string
  color: string
  values: number[]
}

interface GroupedBarsProps {
  categories: string[]
  series: Series[]
  ariaLabel: string
  height?: number
}

export default function GroupedBars({ categories, series, ariaLabel, height = 280 }: GroupedBarsProps) {
  const option = {
    animation: false,
    grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
    legend: { top: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value: number) => formatDecimal(value) },
    xAxis: { type: 'category', data: categories, axisLabel: { color: CHART_TEXT.primary, interval: 0, rotate: categories.length > 5 ? 30 : 0 } },
    yAxis: { type: 'value', axisLabel: { color: CHART_TEXT.secondary }, splitLine: { lineStyle: { color: CHART_GRID } } },
    series: series.map((item) => ({ type: 'bar', name: item.name, data: item.values, itemStyle: { color: item.color }, barMaxWidth: 28 })),
  }
  return (
    <div role="img" aria-label={ariaLabel}>
      <ReactEChartsCore echarts={echarts} option={option} notMerge style={{ height, width: '100%' }} />
    </div>
  )
}
