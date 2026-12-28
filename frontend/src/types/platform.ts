import type { LatLng, RoadClass } from './market'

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

export interface CommuneProfile extends CommuneStats {
  medians: Record<'population' | 'density' | 'pois_per_km2' | 'companies_per_km2' | 'road_km_per_km2', number>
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
  population_worldpop?: number | null
  area_km2: number
  density: number | null
  population_rank: number | null
  density_rank: number | null
}

export interface PopulationAnalytics {
  year: number | null
  years: number[]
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

export type DatasetId = 'boundaries' | 'roads' | 'pois' | 'population' | 'companies' | 'parks' | 'housing'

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
  coverage: number
  status: 'ready' | 'empty'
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
  center_commune: string | null
  near_road: string | null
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

export type TravelMode = 'walk' | 'motorbike'

export interface IsochroneBand {
  minutes: number
  polygon: GeoJSON.Polygon | GeoJSON.MultiPolygon
  area_km2: number
  estimated_population: number | null
  poi_total: number
  poi_groups: Record<string, number>
  company_total: number
  company_industries: Record<string, number>
}

export interface IsochroneResponse {
  center: LatLng
  mode: TravelMode
  speeds_kmh: Record<string, number>
  bands: IsochroneBand[]
  notes: string[]
}

export interface RouteResponse {
  mode: TravelMode
  distance_m: number
  straight_m: number
  access_m: number
  minutes: number
  line: GeoJSON.LineString
  steps: { name: string | null; road_class: RoadClass; distance_m: number }[]
  start: LatLng
  end: LatLng
  notes: string[]
}

export type CustomerGroup = 'resident' | 'worker' | 'student' | 'traveller'

export interface SuggestedSite {
  rank: number
  point: LatLng
  road_name: string | null
  road_class: RoadClass
  score: number
  demand_score: number
  accessibility_score: number
  competition_score: number
  attractors: number
  companies: number
  existing: number
  poi_total: number
  road_m: number
}

export interface SuggestionResponse {
  commune_code: string
  commune_name: string
  group: string
  reach_m: number
  weights: GapWeights
  candidates: number
  insufficient: boolean
  sites: SuggestedSite[]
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
  customer_value: number | null
  road_km_per_km2: number
  existing_per_10k: number | null
  existing: number
  population_score: number
  accessibility_score: number
  competition_score: number
  top5_count: number
  scenarios: number
  best_rank: number
  worst_rank: number
}

export interface TargetGroupItem {
  code: string
  label: string
  count: number
}

export interface InsufficientCommune {
  commune_code: string
  commune_name: string
  poi_total: number
  reason: 'no_population' | 'few_pois'
}

export interface TopShares {
  model: number | null
  no_competition: number | null
  density: number | null
  population: number | null
  random: number
}

export interface GapValidation {
  weights: GapWeights
  chains: { code: string; label: string; target_group: string; stores: number; communes: number; top10: TopShares; top20: TopShares }[]
  notes: string[]
}

export interface MarketGapResponse {
  target_groups: string[]
  customer: CustomerGroup
  weights: GapWeights
  rows: MarketGapRow[]
  insufficient: InsufficientCommune[]
  min_pois: number
  method: string
}

export interface GridCell {
  id: number
  polygon: GeoJSON.Polygon | GeoJSON.MultiPolygon
  centre: LatLng
  population: number
  poi_total: number
  existing_500m: number
  road_m: number
  school_m: number
  score: number | null
  rank: number | null
}

export interface GridResponse {
  commune_code: string
  commune_name: string
  group: string
  cell_m: number
  population: number | null
  cells: GridCell[]
  notes: string[]
}
