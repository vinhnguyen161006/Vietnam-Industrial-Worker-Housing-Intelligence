import type {
  BufferCenter,
  BufferResponse,
  BusinessAnalytics,
  CommuneStats,
  CompareResponse,
  DatasetItem,
  DensityResponse,
  GapWeights,
  MarketGapResponse,
  Overview,
  PoiAnalytics,
  PopulationAnalytics,
  SearchItem,
} from '../types/platform'
import { api } from './api'

export async function fetchOverview(): Promise<Overview> {
  return (await api.get<Overview>('/analytics/overview')).data
}

export interface PopulationFilters {
  year?: number
  unit_type?: string
  min_density?: number
  max_density?: number
  min_population?: number
  max_population?: number
}

export async function fetchPopulation(params: PopulationFilters): Promise<PopulationAnalytics> {
  return (await api.get<PopulationAnalytics>('/analytics/population', { params })).data
}

export async function fetchPoiAnalytics(params: { group?: string; commune?: string; source?: number }): Promise<PoiAnalytics> {
  return (await api.get<PoiAnalytics>('/analytics/poi', { params })).data
}

export async function fetchBusinessAnalytics(params: { industry?: string; commune?: string; location_type?: string }): Promise<BusinessAnalytics> {
  return (await api.get<BusinessAnalytics>('/analytics/business', { params })).data
}

export async function compareCommunes(communes: string[]): Promise<CompareResponse> {
  return (await api.post<CompareResponse>('/analytics/compare', { communes })).data
}

export async function fetchCommuneStats(code: string): Promise<CommuneStats> {
  return (await api.get<CommuneStats>(`/communes/${code}/statistics`)).data
}

export async function searchAll(q: string, types?: string[]): Promise<SearchItem[]> {
  const response = await api.get<{ items: SearchItem[] }>('/search', { params: { q, types }, paramsSerializer: { indexes: null } })
  return response.data.items
}

export async function fetchDatasets(): Promise<DatasetItem[]> {
  return (await api.get<DatasetItem[]>('/datasets')).data
}

export async function runBuffer(center: BufferCenter, radius_km: number): Promise<BufferResponse> {
  return (await api.post<BufferResponse>('/spatial/buffer', { center, radius_km })).data
}

export async function runDensity(metric: 'population' | 'poi' | 'business', group?: string, industry?: string): Promise<DensityResponse> {
  return (await api.post<DensityResponse>('/spatial/density', { metric, group, industry })).data
}

export async function runMarketGap(target_subtypes: string[], weights: GapWeights): Promise<MarketGapResponse> {
  return (await api.post<MarketGapResponse>('/spatial/market-gap', { target_subtypes, weights })).data
}
