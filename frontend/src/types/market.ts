import type { FeatureCollection, Point } from 'geojson'

export type PoiCategory = 'education' | 'health' | 'finance' | 'food' | 'shopping' | 'accommodation' | 'public' | 'religion' | 'transport' | 'leisure'
export type RoadClass = 'major' | 'secondary' | 'street' | 'alley'
export type LocationPrecision = 'exact' | 'address' | 'park'

export interface MarketProfile {
  population: number | null
  area_km2: number
  density: number | null
  poi_counts: Partial<Record<PoiCategory, number>>
  poi_total: number
  companies: number
  parks: number
  road_km: Partial<Record<RoadClass, number>>
}

export interface CommuneMarket extends MarketProfile {
  commune_code: string
  commune_name: string
  unit_type: 'commune' | 'ward' | 'special_zone'
}

export interface ProvinceMarket extends MarketProfile {
  province_code: string
  province_name: string
  communes: number
}

export interface PoiProperties {
  id: number
  name: string | null
  category: PoiCategory
  subtype: string
}

export interface CompanyProperties {
  id: number
  name: string
  industry: string | null
  park_code: string | null
  origin: 'manual' | 'osm'
  location_precision: LocationPrecision
}

export type PoiCollection = FeatureCollection<Point, PoiProperties>
export type CompanyCollection = FeatureCollection<Point, CompanyProperties>
