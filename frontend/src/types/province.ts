import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'

import type { SourceRef } from './dataSource'

export interface LatLng {
  lat: number
  lng: number
}

export interface ProvinceSummary {
  province_code: string
  province_name: string
  province_name_en: string
  unit_type: 'province' | 'city'
  administrative_version: string
  statistical_year: number | null
  population: number | null
  area_km2: number | null
  population_density: number | null
}

export interface ProvinceDetail extends ProvinceSummary {
  population_rank: number | null
  density_rank: number | null
  province_count: number
  label_point: LatLng
  population_source: SourceRef | null
  geometry_source: SourceRef
}

export interface ProvinceFeatureProperties {
  province_code: string
  province_name: string
  province_name_en: string
  unit_type: 'province' | 'city'
  population: number | null
  population_density: number | null
  label_point: LatLng
}

export type ProvinceFeatureCollection = FeatureCollection<Polygon | MultiPolygon, ProvinceFeatureProperties>

export type ProvinceFeature = Feature<Polygon | MultiPolygon, ProvinceFeatureProperties>
