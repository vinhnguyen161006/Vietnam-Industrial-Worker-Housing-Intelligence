import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import { echarts } from './echarts'
import { CHART_TEXT } from './theme'

interface ShareDonutProps {
  label: string
  value: number
  total: number
  color: string
}

export default function ShareDonut({ label, value, total, color }: ShareDonutProps) {
  const share = total > 0 ? value / total : 0
  const option: EChartsOption = {
    animation: false,
    series: [
      {
        type: 'pie',
        radius: ['62%', '88%'],
        silent: true,
        label: {
          show: true,
          position: 'center',
          formatter: `${(share * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`,
          fontSize: 15,
          fontWeight: 600,
          color: CHART_TEXT.primary,
        },
        data: [
          { value, itemStyle: { color } },
          { value: Math.max(total - value, 0), itemStyle: { color: '#e8edf5' } },
        ],
      },
    ],
  }
  return (
    <div className="flex items-center gap-3">
      <div role="img" aria-label={`${label}: ${(share * 100).toFixed(1)}%`} className="h-20 w-20 shrink-0">
        <ReactEChartsCore echarts={echarts} option={option} style={{ height: 80, width: 80 }} />
      </div>
      <p className="text-xs leading-snug text-ink-600">{label}</p>
    </div>
  )
}
