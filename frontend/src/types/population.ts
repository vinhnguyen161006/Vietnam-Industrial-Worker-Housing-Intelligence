import type { Page } from './common'
import type { SourceRef } from './dataSource'
import type { ProvinceSummary } from './province'

export type RankingMetric = 'population' | 'population_density' | 'area_km2'
export type SortOrder = 'asc' | 'desc'
export type SortField = 'province_code' | 'province_name' | 'population' | 'population_density' | 'area_km2'
export type UnitType = 'province' | 'city'

export interface Units {
  population: string
  area: string
  density: string
}

export interface DatasetMeta {
  statistical_year: number
  administrative_version: string
  units: Units
  sources: SourceRef[]
  has_mock_data: boolean
}

export interface PopulationRecord extends ProvinceSummary {
  population_rank: number | null
  density_rank: number | null
}

export interface PopulationPage extends Page<PopulationRecord> {
  meta: DatasetMeta
}

export interface PopulationQuery {
  q?: string
  unit_type?: UnitType
  year?: number
  sort_by?: SortField
  order?: SortOrder
  page?: number
  page_size?: number
}

export interface RankingItem {
  rank: number
  province_code: string
  province_name: string
  province_name_en: string
  value: number
}

export interface RankingResponse {
  metric: RankingMetric
  order: SortOrder
  items: RankingItem[]
  meta: DatasetMeta
}

export interface MetricSummary {
  min: number
  max: number
  mean: number
  median: number
  min_province: RankingItem
  max_province: RankingItem
}

export interface PopulationStatistics {
  province_count: number
  total_population: number
  total_area_km2: number
  national_density: number
  population: MetricSummary
  population_density: MetricSummary
  meta: DatasetMeta
}

export interface DashboardOverview {
  province_count: number
  total_population: number
  national_density: number
  top_population: RankingItem
  top_density: RankingItem
  meta: DatasetMeta
}
