import ReactEChartsCore from 'echarts-for-react/lib/core'

import { formatInteger } from '../../utils/format'
import { CHART_TEXT } from './theme'
import { echarts } from './echarts'
import type { BarDatum } from './BarList'

interface DonutProps {
  data: BarDatum[]
  height?: number
  ariaLabel: string
  onSelect?: (datum: BarDatum) => void
}

export default function Donut({ data, height = 260, ariaLabel, onSelect }: DonutProps) {
  const option = {
    animation: false,
    tooltip: { trigger: 'item', valueFormatter: (value: number) => formatInteger(value) },
    legend: { bottom: 0, type: 'scroll', textStyle: { color: CHART_TEXT.primary } },
    series: [
      {
        type: 'pie',
        radius: ['48%', '72%'],
        center: ['50%', '42%'],
        avoidLabelOverlap: true,
        label: { show: false },
        data: data.map((item) => ({ name: item.label, value: item.value, itemStyle: { color: item.color } })),
      },
    ],
  }
  return (
    <div role="img" aria-label={ariaLabel}>
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        notMerge
        style={{ height, width: '100%' }}
        onEvents={onSelect ? { click: (event: { dataIndex: number }) => onSelect(data[event.dataIndex]) } : undefined}
      />
    </div>
  )
}
