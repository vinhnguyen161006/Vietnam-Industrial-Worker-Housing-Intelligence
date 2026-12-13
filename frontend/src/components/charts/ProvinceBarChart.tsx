import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import { echarts } from './echarts'
import { CHART_GRID, CHART_SERIES, CHART_TEXT } from './theme'

const BASE_COLOR = CHART_SERIES.primary
const HIGHLIGHT_COLOR = CHART_SERIES.highlight
const TEXT_PRIMARY = CHART_TEXT.primary
const TEXT_SECONDARY = CHART_TEXT.secondary
const GRID_COLOR = CHART_GRID

export interface BarDatum {
  code: string
  name: string
  value: number
}

interface ProvinceBarChartProps {
  items: BarDatum[]
  format: (value: number) => string
  valueLabel: string
  highlightCode?: string | null
  onSelect?: (code: string) => void
  height?: number
}

export default function ProvinceBarChart({
  items,
  format,
  valueLabel,
  highlightCode = null,
  onSelect,
  height = 360,
}: ProvinceBarChartProps) {
  const option: EChartsOption = {
    grid: { left: 8, right: 64, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'item',
      valueFormatter: (value) => `${valueLabel}: ${format(Number(value))}`,
    },
    xAxis: {
      type: 'value',
      splitNumber: 4,
      axisLabel: { color: TEXT_SECONDARY, hideOverlap: true, formatter: (value: number) => format(value) },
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
        type: 'bar',
        barMaxWidth: 18,
        data: items.map((item) => ({
          value: item.value,
          itemStyle: {
            color: item.code === highlightCode ? HIGHLIGHT_COLOR : BASE_COLOR,
            borderRadius: [0, 4, 4, 0],
          },
        })),
        label: {
          show: true,
          position: 'right',
          color: TEXT_PRIMARY,
          fontSize: 11,
          formatter: (params) => format(Number(params.value)),
        },
      },
    ],
  }

  return (
    <div role="img" aria-label={`${valueLabel} by province`}>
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
