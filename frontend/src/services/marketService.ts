import type { Page } from '../types/common'
import type { CompanyCollection, CompanyItem, IndustryCode, PoiCollection, PoiGroup, PoiItem, RoadDetail } from '../types/market'
import { api } from './api'

export const ROAD_TILE_URL = `${api.defaults.baseURL}/tiles/roads/{z}/{x}/{y}.pbf`

export async function fetchPoiGeoJson(category?: PoiGroup, commune?: string): Promise<PoiCollection> {
  const response = await api.get<PoiCollection>('/geojson/pois', { params: { category, commune } })
  return response.data
}

export async function fetchCompanyGeoJson(industry?: IndustryCode, commune?: string): Promise<CompanyCollection> {
  const response = await api.get<CompanyCollection>('/geojson/companies', { params: { industry, commune } })
  return response.data
}

export interface PoiQuery {
  category?: PoiGroup
  commune?: string
  q?: string
  source?: number
  page?: number
  page_size?: number
}

export async function fetchPois(params: PoiQuery): Promise<Page<PoiItem>> {
  const response = await api.get<Page<PoiItem>>('/pois', { params })
  return response.data
}

export interface CompanyQuery {
  industry?: IndustryCode
  commune?: string
  q?: string
  location_type?: string
  page?: number
  page_size?: number
}

export async function fetchCompanies(params: CompanyQuery): Promise<Page<CompanyItem>> {
  const response = await api.get<Page<CompanyItem>>('/companies', { params })
  return response.data
}

export async function fetchPoi(id: number): Promise<PoiItem> {
  const response = await api.get<PoiItem>(`/pois/${id}`)
  return response.data
}

export async function fetchCompany(id: number): Promise<CompanyItem> {
  const response = await api.get<CompanyItem>(`/companies/${id}`)
  return response.data
}

export async function fetchRoad(id: number): Promise<RoadDetail> {
  const response = await api.get<RoadDetail>(`/roads/${id}`)
  return response.data
}
