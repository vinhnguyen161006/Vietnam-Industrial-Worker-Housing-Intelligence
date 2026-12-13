import type { EChartsOption } from 'echarts'
import ReactEChartsCore from 'echarts-for-react/lib/core'

import type { CriterionResult } from '../../types/scoring'
import { CRITERION_LABELS, CRITERION_ORDER, CRITERION_SHORT } from '../../utils/labels'
import { echarts } from './echarts'
import { CHART_GRID, CHART_TEXT } from './theme'

interface CriteriaRadarProps {
  criteria: CriterionResult[]
  color?: string
  height?: number
}

export default function CriteriaRadar({ criteria, color = '#1565c0', height = 220 }: CriteriaRadarProps) {
  const byKey = new Map(criteria.map((item) => [item.criterion, item]))
  const values = CRITERION_ORDER.map((key) => Math.round(byKey.get(key)?.scaled ?? 0))
  const option: EChartsOption = {
    animation: false,
    tooltip: { trigger: 'item' },
    radar: {
      radius: '66%',
      indicator: CRITERION_ORDER.map((key) => ({ name: CRITERION_SHORT[key], max: 100 })),
      axisName: { color: CHART_TEXT.secondary, fontSize: 11 },
      splitLine: { lineStyle: { color: CHART_GRID } },
      splitArea: { show: false },
      axisLine: { lineStyle: { color: CHART_GRID } },
    },
    series: [
      {
        type: 'radar',
        name: 'Điểm thành phần',
        symbolSize: 5,
        lineStyle: { width: 2, color },
        itemStyle: { color },
        areaStyle: { color, opacity: 0.18 },
        data: [{ value: values, name: 'Điểm thành phần (0–100)' }],
      },
    ],
  }
  return (
    <div role="img" aria-label={`Điểm thành phần: ${CRITERION_ORDER.map((key, index) => `${CRITERION_LABELS[key]} ${values[index]}`).join(', ')}`}>
      <ReactEChartsCore echarts={echarts} option={option} notMerge style={{ height }} />
    </div>
  )
}
