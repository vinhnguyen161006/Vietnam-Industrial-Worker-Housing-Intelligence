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
  confidence_level: string
  source: SourceRef
}

export interface Assumption {
  name: string
  label: string
  value: number
  unit: string
  level: string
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
  workers_level: string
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
  workers_level: string | null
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

export interface PointFeatureCollection {
  type: 'FeatureCollection'
  features: {
    type: 'Feature'
    properties: Record<string, string | number | null>
    geometry: { type: 'Point'; coordinates: [number, number] }
  }[]
}
