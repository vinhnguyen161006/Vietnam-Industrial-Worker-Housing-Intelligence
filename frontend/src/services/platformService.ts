import type {
  BufferCenter,
  BufferResponse,
  BusinessAnalytics,
  CommuneProfile,
  CompareResponse,
  CustomerGroup,
  DatasetItem,
  DensityResponse,
  GapValidation,
  GapWeights,
  GridResponse,
  IsochroneResponse,
  MarketGapResponse,
  Overview,
  PoiAnalytics,
  PopulationAnalytics,
  RouteResponse,
  SearchItem,
  SuggestionResponse,
  TargetGroupItem,
  TravelMode,
} from '../types/platform'
import type { LatLng } from '../types/market'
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

export async function fetchCommuneStats(code: string): Promise<CommuneProfile> {
  return (await api.get<CommuneProfile>(`/communes/${code}/statistics`)).data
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

export async function runMarketGap(target_groups: string[], weights: GapWeights, customer: CustomerGroup = 'resident'): Promise<MarketGapResponse> {
  return (await api.post<MarketGapResponse>('/spatial/market-gap', { target_groups, weights, customer })).data
}

export async function fetchTargetGroups(): Promise<TargetGroupItem[]> {
  return (await api.get<TargetGroupItem[]>('/spatial/target-groups')).data
}

export async function fetchGapValidation(): Promise<GapValidation> {
  return (await api.get<GapValidation>('/spatial/market-gap/validation')).data
}

export async function runIsochrone(center: BufferCenter, mode: TravelMode): Promise<IsochroneResponse> {
  return (await api.post<IsochroneResponse>('/spatial/isochrone', { center, mode }, { timeout: 30000 })).data
}

export async function runRoute(start: LatLng, end: LatLng, mode: TravelMode): Promise<RouteResponse> {
  return (await api.post<RouteResponse>('/spatial/route', { start, end, mode }, { timeout: 30000 })).data
}

export async function fetchSuggestions(commune: string, group: string): Promise<SuggestionResponse> {
  return (await api.get<SuggestionResponse>(`/communes/${encodeURIComponent(commune)}/suggestions`, { params: { group } })).data
}

export async function fetchGrid(commune: string, group: string): Promise<GridResponse> {
  return (await api.get<GridResponse>(`/communes/${commune}/grid`, { params: { group } })).data
}
