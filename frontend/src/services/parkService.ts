import type { Page } from '../types/common'
import type { DemandParams, DemandResponse, ParkItem, PointFeatureCollection } from '../types/park'
import { api } from './api'

export async function fetchParks(province: string): Promise<Page<ParkItem>> {
  const response = await api.get<Page<ParkItem>>('/parks', { params: { province, page_size: 500 } })
  return response.data
}

export async function fetchDemand(params: DemandParams): Promise<DemandResponse> {
  const response = await api.get<DemandResponse>('/demand', { params })
  return response.data
}

export async function fetchParkGeoJson(province: string): Promise<PointFeatureCollection> {
  const response = await api.get<PointFeatureCollection>('/geojson/parks', { params: { province } })
  return response.data
}

export const DEFAULT_DEMAND_PARAMS: DemandParams = { r: 0.6, T: 30, persons_per_unit: 2.5 }
