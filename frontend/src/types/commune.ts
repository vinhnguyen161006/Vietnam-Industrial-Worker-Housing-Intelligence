import type { Feature, FeatureCollection, MultiPolygon } from 'geojson'

import type { SourceRef } from './dataSource'
import type { LatLng } from './province'

export interface CommuneSummary {
  commune_code: string
  commune_name: string
  commune_name_en: string
  unit_type: 'commune' | 'ward' | 'special_zone'
  province_code: string
  administrative_version: string
  gis_area_km2: number
  population: number | null
  population_year: number | null
  population_density: number | null
  confidence_level: 'A' | 'B' | 'C' | 'D' | null
  population_status: 'loaded' | 'no data'
}

export interface CommuneDetail extends CommuneSummary {
  label_point: LatLng
  population_source: SourceRef | null
  geometry_source: SourceRef
}

export interface CommuneFeatureProperties {
  commune_code: string
  commune_name: string
  unit_type: 'commune' | 'ward' | 'special_zone'
  province_code: string
  population: number | null
  population_density: number | null
}

export type CommuneFeatureCollection = FeatureCollection<MultiPolygon, CommuneFeatureProperties> & {
  outline?: MultiPolygon | null
}

export type CommuneFeature = Feature<MultiPolygon, CommuneFeatureProperties>

export interface QualityCheck {
  check_name: string
  scope: string
  status: 'pass' | 'warn' | 'fail'
  observed: number | null
  expected: number | null
  threshold: number | null
  message: string
  run_at: string
}
