import type { Page } from '../types/common'
import type {
  DemandParams,
  DemandResponse,
  HousingProjectItem,
  ParkItem,
  PointFeatureCollection,
  ProvinceDemandList,
  ProvinceWorkerItem,
  RentalPriceItem,
} from '../types/park'
import { api } from './api'

export async function fetchParks(province: string): Promise<Page<ParkItem>> {
  const response = await api.get<Page<ParkItem>>('/parks', { params: { province, page_size: 500 } })
  return response.data
}

export async function fetchAllParks(): Promise<Page<ParkItem>> {
  const response = await api.get<Page<ParkItem>>('/parks', { params: { page_size: 500 } })
  return response.data
}

export async function fetchHousingProjects(province: string): Promise<Page<HousingProjectItem>> {
  const response = await api.get<Page<HousingProjectItem>>('/housing-projects', { params: { province, page_size: 500 } })
  return response.data
}

export async function fetchRentalPrices(province: string): Promise<Page<RentalPriceItem>> {
  const response = await api.get<Page<RentalPriceItem>>('/rental-prices', { params: { province } })
  return response.data
}

export async function fetchProvinceWorkers(province: string): Promise<Page<ProvinceWorkerItem>> {
  const response = await api.get<Page<ProvinceWorkerItem>>('/province-workers', { params: { province } })
  return response.data
}

export async function fetchDemand(province: string, params: DemandParams): Promise<DemandResponse> {
  const response = await api.get<DemandResponse>('/demand', { params: { province, ...params } })
  return response.data
}

export async function fetchProvinceDemand(params: DemandParams): Promise<ProvinceDemandList> {
  const response = await api.get<ProvinceDemandList>('/demand/provinces', { params })
  return response.data
}

export async function fetchParkGeoJson(province: string): Promise<PointFeatureCollection> {
  const response = await api.get<PointFeatureCollection>('/geojson/parks', { params: { province } })
  return response.data
}

export async function fetchHousingGeoJson(province: string): Promise<PointFeatureCollection> {
  const response = await api.get<PointFeatureCollection>('/geojson/housing', { params: { province } })
  return response.data
}

export const DEFAULT_DEMAND_PARAMS: DemandParams = { r: 0.6, T: 30, k: 1.3, persons_per_unit: 2.5 }
