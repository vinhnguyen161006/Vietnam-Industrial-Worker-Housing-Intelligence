import type { ScoreRequest, ScoreResponse, SensitivityResponse } from '../types/scoring'
import { api } from './api'

export async function fetchScores(request: ScoreRequest): Promise<ScoreResponse> {
  const response = await api.post<ScoreResponse>('/score', request)
  return response.data
}

export async function fetchSensitivity(request: ScoreRequest & { commune: string }): Promise<SensitivityResponse> {
  const response = await api.post<SensitivityResponse>('/sensitivity', request)
  return response.data
}
