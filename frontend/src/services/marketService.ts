import type { CommuneMarket, CompanyCollection, PoiCollection, ProvinceMarket } from '../types/market'
import { api } from './api'

export const ROAD_TILE_URL = `${api.defaults.baseURL}/tiles/roads/{z}/{x}/{y}.pbf`

export async function fetchPoiGeoJson(): Promise<PoiCollection> {
  const response = await api.get<PoiCollection>('/geojson/pois')
  return response.data
}

export async function fetchCompanyGeoJson(): Promise<CompanyCollection> {
  const response = await api.get<CompanyCollection>('/geojson/companies')
  return response.data
}

export async function fetchMarketSummary(): Promise<ProvinceMarket> {
  const response = await api.get<ProvinceMarket>('/market/summary')
  return response.data
}

export async function fetchCommuneMarket(communeCode: string): Promise<CommuneMarket> {
  const response = await api.get<CommuneMarket>(`/communes/${communeCode}/market`)
  return response.data
}
