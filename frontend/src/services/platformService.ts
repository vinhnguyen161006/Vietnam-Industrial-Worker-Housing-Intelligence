import type {
  BufferCenter,
  BufferResponse,
  BusinessAnalytics,
  CommuneStats,
  CompareResponse,
  DatasetId,
  DatasetItem,
  DatasetQuality,
  DensityResponse,
  GapWeights,
  HistoryItem,
  ImportReport,
  LayerInfo,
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

export async function fetchLayers(): Promise<LayerInfo[]> {
  return (await api.get<LayerInfo[]>('/map/layers')).data
}

export async function fetchDatasets(): Promise<DatasetItem[]> {
  return (await api.get<DatasetItem[]>('/datasets')).data
}

export async function fetchQuality(id: DatasetId): Promise<DatasetQuality> {
  return (await api.get<DatasetQuality>(`/datasets/${id}/quality`)).data
}

export async function fetchHistory(id: DatasetId): Promise<HistoryItem[]> {
  return (await api.get<HistoryItem[]>(`/datasets/${id}/history`)).data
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

export async function importDataset(dataset: string, mode: 'preview' | 'commit', file: File): Promise<ImportReport> {
  const response = await api.post<ImportReport>('/datasets/import', file, {
    params: { dataset, mode, file_name: file.name },
    headers: { 'Content-Type': 'application/octet-stream' },
    timeout: 120000,
  })
  return response.data
}

export async function updateRecord(kind: 'pois' | 'companies', id: number, body: Record<string, unknown>): Promise<void> {
  await api.patch(`/${kind}/${id}`, body)
}

export async function verifyRecord(kind: 'pois' | 'companies', id: number): Promise<void> {
  await api.post(`/${kind}/${id}/verify`)
}

export async function deleteRecord(kind: 'pois' | 'companies', id: number): Promise<void> {
  await api.delete(`/${kind}/${id}`)
}
