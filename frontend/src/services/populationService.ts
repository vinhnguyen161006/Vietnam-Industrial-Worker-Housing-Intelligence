import type { PopulationPage, PopulationQuery, PopulationStatistics, RankingMetric, RankingResponse, SortOrder } from '../types/population'
import { api } from './api'

export async function fetchPopulation(query: PopulationQuery): Promise<PopulationPage> {
  const response = await api.get<PopulationPage>('/population', { params: query })
  return response.data
}

export async function fetchRankings(metric: RankingMetric, order: SortOrder, limit: number): Promise<RankingResponse> {
  const response = await api.get<RankingResponse>('/population/rankings', { params: { metric, order, limit } })
  return response.data
}

export async function fetchStatistics(): Promise<PopulationStatistics> {
  const response = await api.get<PopulationStatistics>('/population/statistics')
  return response.data
}
