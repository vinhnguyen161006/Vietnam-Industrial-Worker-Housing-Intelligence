import type { LatLng } from './market'

export interface CommuneStats {
  commune_code: string
  commune_name: string
  unit_type: string
  population: number | null
  population_year: number | null
  area_km2: number
  density: number | null
  poi_counts: Record<string, number>
  poi_total: number
  company_counts: Record<string, number>
  company_total: number
  companies_per_km2: number
  companies_per_1000_people: number | null
  road_km: Record<string, number>
  road_km_total: number
  parks: number
}

export interface RankedCommune {
  commune_code: string
  commune_name: string
  value: number
}

export interface CountItem {
  code: string
  count: number
}

export interface Insight {
  key: string
  value: number
  commune_code: string | null
  commune_name: string | null
  group: string | null
  link: string
}

export interface Overview {
  kpis: {
    population: number | null
    population_year: number | null
    communes: number
    area_km2: number
    pois: number
    companies: number
    road_km: number
  }
  top_population: RankedCommune[]
  top_density: RankedCommune[]
  poi_groups: CountItem[]
  industries: CountItem[]
  insights: Insight[]
}

export interface PopulationRow {
  commune_code: string
  commune_name: string
  unit_type: string
  population: number | null
  area_km2: number
  density: number | null
  population_rank: number | null
  density_rank: number | null
}

export interface PopulationAnalytics {
  year: number | null
  years: number[]
  confidence_level: string | null
  total_population: number
  average_density: number | null
  units: number
  highest_population: RankedCommune | null
  highest_density: RankedCommune | null
  rows: PopulationRow[]
  by_unit_type: { unit_type: string; units: number; population: number }[]
}

export interface MatrixRow {
  commune_code: string
  commune_name: string
  total: number
  counts: Record<string, number>
  per_km2: number
}

export interface PoiAnalytics {
  total: number
  groups: CountItem[]
  matrix: MatrixRow[]
  sources: { source_id: number; source_name: string; count: number }[]
}

export interface BusinessAnalytics {
  total: number
  communes_covered: number
  industries: CountItem[]
  matrix: MatrixRow[]
  top_by_count: RankedCommune[]
  top_by_density: RankedCommune[]
  location_types: CountItem[]
}

export interface CompareResponse {
  communes: CommuneStats[]
  insights: Insight[]
}

export type DatasetId = 'boundaries' | 'roads' | 'pois' | 'population' | 'companies'

export interface SearchItem {
  type: 'commune' | 'poi' | 'company' | 'road'
  id: string
  name: string
  subtitle: string | null
  point: LatLng | null
}

export interface LayerInfo {
  id: DatasetId
  records: number
  year: number | null
  updated: string | null
}

export interface DatasetItem extends LayerInfo {
  sources: string[]
  source_urls: string[]
  confidence_level: string | null
  coverage: number
  status: 'ready' | 'empty'
}

export interface QualityMetric {
  key: 'completeness' | 'coordinate_validity' | 'geographic_coverage' | 'duplicate_rate' | 'verification_rate'
  value: number | null
  numerator: number | null
  denominator: number | null
}

export interface DatasetQuality {
  id: DatasetId
  metrics: QualityMetric[]
  optional_fields: Record<string, number>
}

export interface HistoryItem {
  id: number
  step: string
  dataset: string | null
  status: string
  started_at: string
  finished_at: string | null
  rows_ok: number | null
  rows_failed: number | null
  file_name: string | null
  user_email: string | null
  message: string | null
}

export type BufferCenter = { point: LatLng } | { poi_id: number } | { company_id: number } | { park_code: string }

export interface BufferPoint {
  id: number
  name: string | null
  group: string
  point: LatLng
  distance_m: number
}

export interface BufferResponse {
  center: LatLng
  radius_km: number
  polygon: GeoJSON.Polygon
  poi_total: number
  poi_groups: Record<string, number>
  company_total: number
  company_industries: Record<string, number>
  pois: BufferPoint[]
  companies: BufferPoint[]
  communes: { commune_code: string; commune_name: string; area_share: number; estimated_population: number | null }[]
  estimated_population: number | null
  population_method: 'area_weighted'
  notes: string[]
}

export interface DensityResponse {
  metric: string
  unit: string
  breaks: number[]
  rows: { commune_code: string; commune_name: string; value: number; density: number | null; count: number }[]
}

export interface GapWeights {
  population: number
  accessibility: number
  competition: number
}

export interface MarketGapRow {
  rank: number
  commune_code: string
  commune_name: string
  score: number
  population_density: number | null
  road_km_per_km2: number
  existing_per_10k: number | null
  existing: number
  population_score: number
  accessibility_score: number
  competition_score: number
}

export interface MarketGapResponse {
  target_subtypes: string[]
  weights: GapWeights
  rows: MarketGapRow[]
  method: string
}

export interface ImportReport {
  dataset: 'pois' | 'companies' | 'population'
  mode: 'preview' | 'commit'
  file_name: string
  rows_total: number
  rows_ok: number
  rows_failed: number
  errors: { row: number | null; field: string | null; message: string }[]
  committed: boolean
  sample: Record<string, unknown>[]
}
