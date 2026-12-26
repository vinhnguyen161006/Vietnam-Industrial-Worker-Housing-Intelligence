import ReactEChartsCore from 'echarts-for-react/lib/core'

import { formatDecimal } from '../../utils/format'
import { CHART_GRID, CHART_TEXT } from './theme'
import { echarts } from './echarts'

export interface BarDatum {
  label: string
  value: number
  color?: string
  id?: string
}

interface BarListProps {
  data: BarDatum[]
  color?: string
  unit?: string
  height?: number
  onSelect?: (datum: BarDatum) => void
  ariaLabel: string
}

export default function BarList({ data, color = '#2563eb', unit = '', height, onSelect, ariaLabel }: BarListProps) {
  const reversed = [...data].reverse()
  const option = {
    animation: false,
    grid: { left: 8, right: 40, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (value: number) => `${formatDecimal(value)}${unit ? ` ${unit}` : ''}`,
    },
    xAxis: { type: 'value', axisLabel: { color: CHART_TEXT.secondary, hideOverlap: true, formatter: (value: number) => formatDecimal(value) }, splitLine: { lineStyle: { color: CHART_GRID } } },
    yAxis: { type: 'category', data: reversed.map((item) => item.label), axisLabel: { color: CHART_TEXT.primary, width: 140, lineHeight: 13, overflow: 'break' }, axisTick: { show: false } },
    series: [
      {
        type: 'bar',
        data: reversed.map((item) => ({ value: item.value, itemStyle: { color: item.color ?? color } })),
        barMaxWidth: 18,
        label: { show: true, position: 'right', color: CHART_TEXT.secondary, formatter: (item: { value: number }) => formatDecimal(item.value) },
      },
    ],
  }
  return (
    <div role="img" aria-label={ariaLabel}>
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        notMerge
        style={{ height: height ?? Math.max(160, data.length * 28 + 16), width: '100%' }}
        onEvents={onSelect ? { click: (event: { dataIndex: number }) => onSelect(reversed[event.dataIndex]) } : undefined}
      />
    </div>
  )
}
