import type { Assumption } from './park'

export type CriterionKey = 'allocated_gap' | 'access' | 'labour_pool' | 'rent' | 'competition' | 'confidence'

export interface ScoreScenario {
  r: number
  T: number
  k: number | null
  persons_per_unit: number
}

export interface ScoreRequest {
  weights?: Record<string, number>
  scenario?: ScoreScenario
  top_n?: number
  province?: string
  commune?: string
}

export interface CriterionResult {
  criterion: CriterionKey
  label: string
  unit: string
  lower_is_better: boolean
  raw: number | null
  scaled: number | null
  weight: number
  contribution: number
  no_spread: boolean
  missing: boolean
}

export interface ScoredCommune {
  rank: number
  commune_code: string
  commune_name: string
  province_code: string
  score: number
  confidence: number
  missing: string[]
  criteria: CriterionResult[]
}

export interface ScoreResponse {
  weights: Record<CriterionKey, number>
  assumptions: Assumption[]
  total: number
  histogram: number[]
  items: ScoredCommune[]
  selected: ScoredCommune | null
  notes: string[]
  disclaimer: string
}

export interface SensitivityPoint {
  direction: 'minus' | 'plus'
  weight: number
  score: number
  delta: number
  rank: number
  in_top: boolean
}

export interface SensitivityRow {
  criterion: CriterionKey
  label: string
  weight: number
  points: SensitivityPoint[]
}

export interface SensitivityResponse {
  commune_code: string
  commune_name: string
  baseline_score: number
  baseline_rank: number
  top_n: number
  rows: SensitivityRow[]
}

export interface ProvinceScoreSummary {
  province_code: string
  communes: number
  mean_score: number
  median_score: number
  max_score: number
  top_100: number
  criteria: Record<CriterionKey, number | null>
  histogram: number[]
}

export interface ProvinceScoreList {
  weights: Record<CriterionKey, number>
  items: ProvinceScoreSummary[]
}
