import type { CriterionKey, ScoredCommune } from '../types/scoring'
import { CRITERION_LABELS, CRITERION_STRENGTHS } from './labels'

export function strengthText(item: ScoredCommune, count = 2): string {
  const strong = [...item.criteria]
    .filter((criterion) => !criterion.missing && (criterion.scaled ?? 0) >= 50)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, count)
    .map((criterion) => CRITERION_STRENGTHS[criterion.criterion as CriterionKey])
  if (strong.length === 0) return 'Không có tiêu chí nổi bật'
  const text = strong.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function weaknessText(item: ScoredCommune): string | null {
  const weak = [...item.criteria]
    .filter((criterion) => !criterion.missing && criterion.weight > 0 && (criterion.scaled ?? 100) < 35)
    .sort((a, b) => (a.scaled ?? 0) - (b.scaled ?? 0))
    .slice(0, 2)
    .map((criterion) => CRITERION_LABELS[criterion.criterion as CriterionKey].toLowerCase())
  return weak.length > 0 ? `Điểm thấp ở: ${weak.join(', ')}` : null
}
