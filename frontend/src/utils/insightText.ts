import type { Insight } from '../types/platform'
import { formatDecimal, formatInteger } from './format'
import { INDUSTRY_LABELS, POI_GROUP_LABELS } from './labels'

export function insightText(insight: Insight): string {
  const place = insight.commune_name ?? ''
  switch (insight.key) {
    case 'highest_density':
      return `${place} có mật độ dân số cao nhất: ≈${formatInteger(insight.value)} người/km²`
    case 'most_companies':
      return `${place} có nhiều doanh nghiệp nhất: ${formatInteger(insight.value)}`
    case 'top_poi_group':
      return `Nhóm điểm quan tâm nhiều nhất là ${(POI_GROUP_LABELS[insight.group ?? ''] ?? '').toLowerCase()}: ${formatInteger(insight.value)} điểm`
    case 'top_industry':
      return `Ngành có nhiều doanh nghiệp nhất là ${(INDUSTRY_LABELS[insight.group ?? ''] ?? '').toLowerCase()}: ${formatInteger(insight.value)}`
    case 'highest_population':
      return `${place} có dân số cao nhất: ≈${formatInteger(insight.value)} người`
    case 'most_pois':
      return `${place} có nhiều điểm quan tâm nhất: ${formatInteger(insight.value)}`
    case 'highest_companies_per_1000':
      return `${place} có mật độ doanh nghiệp cao nhất: ${formatDecimal(insight.value)} trên 1.000 dân`
    default:
      return `${place} ${formatDecimal(insight.value)}`
  }
}
