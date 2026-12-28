import type { CustomerGroup, GapValidation, GapWeights, MarketGapRow } from '../types/platform'
import { formatDecimal, formatInteger } from './format'

const NONE_RECORDED = 'Chưa ghi nhận điểm cùng loại'

export const DEFAULT_TARGET_GROUP = 'grocery'
export const CUSTOMER_GROUPS: { key: CustomerGroup; label: string; part: string; column: string }[] = [
  { key: 'resident', label: 'Cư dân', part: 'Dân số', column: 'Mật độ (≈)' },
  { key: 'worker', label: 'Người đi làm', part: 'Doanh nghiệp', column: 'Doanh nghiệp/km²' },
  { key: 'student', label: 'Người học', part: 'Nơi học', column: 'Điểm giáo dục/km²' },
  { key: 'traveller', label: 'Người đi lại', part: 'Điểm giao thông', column: 'Điểm giao thông/km²' },
]

export function customerInfo(customer: string | null) {
  return CUSTOMER_GROUPS.find((item) => item.key === customer) ?? CUSTOMER_GROUPS[0]
}

export interface GapPart {
  key: keyof GapWeights
  label: string
  score: number
  contribution: number
  maximum: number
}

export function gapParts(row: MarketGapRow, weights: GapWeights, customer: CustomerGroup = 'resident'): GapPart[] {
  const parts = [
    { key: 'population', label: customerInfo(customer).part, score: row.population_score },
    { key: 'accessibility', label: 'Tiếp cận', score: row.accessibility_score },
    { key: 'competition', label: 'Cạnh tranh thấp', score: row.competition_score },
  ] as const
  return parts.map((part) => ({ ...part, contribution: part.score * weights[part.key], maximum: 100 * weights[part.key] }))
}

export function stabilityLabel(row: MarketGapRow): string | null {
  if (row.top5_count === 0) return null
  return row.top5_count === row.scenarios ? 'Ổn định' : 'Nhạy với trọng số'
}

export function explainGap(row: MarketGapRow, weights: GapWeights, total: number, customer: CustomerGroup = 'resident'): string[] {
  const parts = gapParts(row, weights, customer).filter((part) => part.maximum > 0)
  const strongest = parts.reduce((best, part) => (part.contribution > best.contribution ? part : best))
  const weakest = parts.reduce((worst, part) => (part.maximum - part.contribution > worst.maximum - worst.contribution ? part : worst))
  const lines = [`Đóng góp nhiều nhất: ${strongest.label.toLowerCase()}, ${formatDecimal(strongest.contribution)} trên ${formatDecimal(row.score)} điểm.`]
  if (weakest.maximum - weakest.contribution >= 1) {
    lines.push(`Mất điểm nhiều nhất: ${weakest.label.toLowerCase()}, được ${formatDecimal(weakest.contribution)} trên tối đa ${formatDecimal(weakest.maximum)}.`)
  }
  lines.push(
    row.existing === 0
      ? `${NONE_RECORDED}.`
      : `Đã có ${formatInteger(row.existing)} điểm cùng loại, tức ${formatDecimal(row.existing_per_10k)} điểm trên 10.000 dân.`,
  )
  const steady = stabilityLabel(row)
  const range = row.best_rank === row.worst_rank ? `luôn giữ hạng ${row.rank}` : `dao động từ hạng ${row.best_rank} đến ${row.worst_rank}`
  lines.push(`Khi đổi trọng số 20%, ${range} trên ${total} xã, phường${steady ? ` (${steady.toLowerCase()} trong top 5)` : ''}.`)
  return lines
}

export function validationSummary(validation: GapValidation): string {
  const lost = validation.chains.filter((chain) => (chain.top20.model ?? 0) < Math.max(chain.top20.density ?? 0, chain.top20.population ?? 0))
  const result =
    lost.length === 0
      ? `Mô hình không thua mốc dân số ở nhóm nào trong ${validation.chains.length} nhóm chuỗi.`
      : `Mô hình thua mốc dân số ở ${lost.length}/${validation.chains.length} nhóm chuỗi.`
  const penalised = validation.chains.filter((chain) => (chain.top20.no_competition ?? 0) > (chain.top20.model ?? 0))
  const reason = penalised.length > 0 ? ` Bỏ điểm trừ cạnh tranh thì kết quả tăng ở ${penalised.length}/${validation.chains.length} nhóm.` : ''
  return `${result}${reason}`
}

export const DEFAULT_WEIGHTS: GapWeights = { population: 0.4, accessibility: 0.3, competition: 0.3 }

export function weightsParam(weights: GapWeights): string {
  return [weights.population, weights.accessibility, weights.competition].map((value) => Math.round(value * 100)).join('-')
}

export function parseWeights(raw: string | null): GapWeights {
  const values = (raw ?? '').split('-').map(Number)
  const valid = values.length === 3 && values.every((value) => Number.isInteger(value) && value >= 0) && values.reduce((sum, value) => sum + value, 0) === 100
  return valid ? { population: values[0] / 100, accessibility: values[1] / 100, competition: values[2] / 100 } : DEFAULT_WEIGHTS
}
