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

export default function Donut({ data, height, ariaLabel, onSelect }: DonutProps) {
  const many = data.length > 5
  const option = {
    animation: false,
    tooltip: { trigger: 'item', valueFormatter: (value: number) => formatInteger(value) },
    legend: { bottom: 0, itemWidth: 12, itemHeight: 10, textStyle: { color: CHART_TEXT.primary } },
    series: [
      {
        type: 'pie',
        radius: ['36%', '56%'],
        center: ['50%', many ? '32%' : '42%'],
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
        style={{ height: height ?? (many ? 340 : 260), width: '100%' }}
        onEvents={onSelect ? { click: (event: { dataIndex: number }) => onSelect(data[event.dataIndex]) } : undefined}
      />
    </div>
  )
}
