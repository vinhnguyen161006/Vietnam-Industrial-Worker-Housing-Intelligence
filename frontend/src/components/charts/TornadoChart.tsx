import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import type { SensitivityRow } from '../../types/scoring'
import { CRITERION_LABELS } from '../../utils/labels'
import { echarts } from './echarts'
import { CHART_GRID, CHART_SERIES, CHART_SURFACE, CHART_TEXT } from './theme'

interface TornadoChartProps {
  rows: SensitivityRow[]
}

export default function TornadoChart({ rows }: TornadoChartProps) {
  const pick = (row: SensitivityRow, direction: 'minus' | 'plus') =>
    row.points.find((point) => point.direction === direction)?.delta ?? 0

  const option: EChartsOption = {
    grid: { left: 8, right: 32, top: 40, bottom: 36, containLabel: true },
    legend: { top: 0, textStyle: { color: CHART_TEXT.primary } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) },
    xAxis: {
      type: 'value',
      name: 'Thay đổi điểm',
      nameLocation: 'middle',
      nameGap: 28,
      axisLabel: { color: CHART_TEXT.secondary },
      splitLine: { lineStyle: { color: CHART_GRID } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((row) => CRITERION_LABELS[row.criterion]),
      axisLabel: { color: CHART_TEXT.primary },
      axisTick: { show: false },
    },
    series: [
      {
        name: 'Trọng số −10',
        type: 'bar',
        barMaxWidth: 14,
        data: rows.map((row) => pick(row, 'minus')),
        itemStyle: { color: CHART_SERIES.population, borderColor: CHART_SURFACE, borderWidth: 2 },
      },
      {
        name: 'Trọng số +10',
        type: 'bar',
        barMaxWidth: 14,
        data: rows.map((row) => pick(row, 'plus')),
        itemStyle: { color: CHART_SERIES.primary, borderColor: CHART_SURFACE, borderWidth: 2 },
      },
    ],
  }

  return (
    <div role="img" aria-label="Độ nhạy của điểm theo từng trọng số">
      <ReactEChartsCore echarts={echarts} option={option} notMerge lazyUpdate style={{ height: rows.length * 44 + 90 }} />
    </div>
  )
}
