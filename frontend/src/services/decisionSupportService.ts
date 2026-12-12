import type { CompareRequest, ScoreResponse, ScoreWeights } from '../types/decisionSupport'
import { api } from './api'

export async function fetchScoreRankings(weights: ScoreWeights): Promise<ScoreResponse> {
  const response = await api.get<ScoreResponse>('/decision-support/rankings', { params: weights })
  return response.data
}

export async function compareProvinces(codes: string[], weights: ScoreWeights): Promise<ScoreResponse> {
  const body: CompareRequest = { province_codes: codes, weights }
  const response = await api.post<ScoreResponse>('/decision-support/compare', body)
  return response.data
}
