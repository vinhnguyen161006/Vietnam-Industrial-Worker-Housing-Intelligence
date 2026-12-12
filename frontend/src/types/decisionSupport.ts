import type { DatasetMeta, UnitType } from './population'

export interface ScoreWeights {
  population_weight: number
  density_weight: number
}

export interface IndicatorInfo {
  key: string
  label: string
  unit: string
  weight: number
  min: number | null
  max: number | null
}

export interface IndicatorScore {
  value: number | null
  score: number | null
  contribution: number | null
}

export interface ProvinceScore {
  rank: number | null
  province_code: string
  province_name: string
  province_name_en: string
  unit_type: UnitType
  score: number | null
  indicators: Record<string, IndicatorScore>
}

export interface ScoreResponse {
  weights: ScoreWeights
  indicators: IndicatorInfo[]
  items: ProvinceScore[]
  province_count: number
  meta: DatasetMeta
}

export interface CompareRequest {
  province_codes: string[]
  weights: ScoreWeights
  year?: number | null
}
