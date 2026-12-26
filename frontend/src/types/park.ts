export interface SourceRef {
  source_name: string
  publisher: string
  source_url: string
  statistical_year: number
  administrative_version: string
  data_status: 'official' | 'derived' | 'mock'
  collection_date: string
  license: string | null
}

export interface ParkItem {
  park_code: string
  name: string
  province_code: string
  status: 'operating' | 'planned'
  area_ha: number
  occupancy: number | null
  latitude: number
  longitude: number
  notes: string | null
  source: SourceRef
}

export interface PointFeatureCollection {
  type: 'FeatureCollection'
  features: {
    type: 'Feature'
    properties: Record<string, string | number | null>
    geometry: { type: 'Point'; coordinates: [number, number] }
  }[]
}

export interface Assumption {
  name: string
  label: string
  value: number
  unit: string
  origin: string
}

export interface ParkDemand {
  park_code: string
  name: string
  area_ha: number
  occupancy: number | null
  occupancy_assumed: boolean
  workers: number
  demand: number
  supply: number
  gap: number
  allocated: number
  unallocated: boolean
}

export interface CommuneDemand {
  commune_code: string
  commune_name: string
  allocated_gap: number
}

export interface DemandResponse {
  province_code: string
  status: 'ok' | 'no verified data' | 'no parks'
  message: string | null
  workers_total: number | null
  workers_year: number | null
  workers_source: SourceRef | null
  share_origin: string | null
  assumptions: Assumption[]
  parks: ParkDemand[]
  communes: CommuneDemand[]
  total_demand: number
  total_supply: number
  total_gap: number
  total_allocated: number
  unallocated_parks: string[]
}

export interface DemandParams {
  r: number
  T: number
  k?: number
  persons_per_unit: number
  m?: number
  workers?: number
}

export interface HousingProjectItem {
  project_code: string
  name: string
  province_code: string
  commune_code: string | null
  units: number
  status: 'planned' | 'under_construction' | 'operating'
  rent_vnd_month: number | null
  latitude: number
  longitude: number
  notes: string | null
  source: SourceRef
}

export interface RentalPriceItem {
  province_code: string
  unit_type: string
  min_vnd: number
  max_vnd: number
  effective_date: string
  source: SourceRef
}

export type HousingStockCategory = 'rental_rooms' | 'rental_room_places' | 'social_housing_persons' | 'own_home_share' | 'social_housing_units_completed' | 'social_housing_unmet'

export interface HousingStockItem {
  province_code: string
  category: HousingStockCategory
  year: number
  value: number
  unit: string
  source: SourceRef
}
