import type { FeatureCollection, Point } from 'geojson'

export const POI_GROUPS = [
  'commercial',
  'healthcare',
  'education',
  'transportation',
  'financial',
  'food',
  'accommodation',
  'public_services',
  'religion',
  'industrial',
] as const
export type PoiGroup = (typeof POI_GROUPS)[number]

export const INDUSTRIES = [
  'manufacturing',
  'logistics',
  'retail',
  'construction',
  'real_estate',
  'food_beverage',
  'it',
  'industrial_infrastructure',
  'other_services',
  'unknown',
] as const
export type IndustryCode = (typeof INDUSTRIES)[number]

export const ROAD_CLASSES = ['national', 'provincial', 'inter_commune', 'local', 'alley'] as const
export type RoadClass = (typeof ROAD_CLASSES)[number]

export type LocationType = 'headquarters' | 'operating_site' | 'unknown'
export type LocationPrecision = 'exact' | 'address' | 'park'

export interface PoiProperties {
  id: number
  name: string | null
  category: PoiGroup
  subtype: string
  commune_code: string | null
}

export interface CompanyProperties {
  id: number
  name: string
  industry: string | null
  industry_code: IndustryCode
  park_code: string | null
  commune_code: string | null
  origin: 'manual' | 'osm' | 'admin'
  location_type: LocationType
  location_precision: LocationPrecision
}

export type PoiCollection = FeatureCollection<Point, PoiProperties>
export type CompanyCollection = FeatureCollection<Point, CompanyProperties>

export interface PoiItem {
  id: number
  name: string | null
  category: PoiGroup
  subtype: string
  commune_code: string | null
  commune_name: string | null
  park_code: string | null
  latitude: number
  longitude: number
  source_id: number
  source_name: string
  source_url: string
  source_date: string
  verified_at: string | null
  edited_at: string | null
  confidence_level: string
}

export interface CompanyItem {
  id: number
  name: string
  industry: string | null
  industry_code: IndustryCode
  address: string | null
  tax_code: string | null
  park_code: string | null
  commune_code: string | null
  commune_name: string | null
  origin: 'manual' | 'osm' | 'admin'
  location_type: LocationType
  location_precision: LocationPrecision
  latitude: number
  longitude: number
  source_id: number
  source_name: string
  source_url: string
  source_date: string
  verified_at: string | null
  edited_at: string | null
  confidence_level: string
}

export interface RoadDetail {
  id: number
  name: string | null
  ref: string | null
  road_class: RoadClass
  highway: string
  length_m: number | null
  communes: string[]
  source_name: string
  source_url: string
  source_date: string
  centroid: LatLng
}

export interface LatLng {
  lat: number
  lng: number
}
