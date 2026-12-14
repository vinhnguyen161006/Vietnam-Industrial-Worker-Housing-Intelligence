import type { Page } from '../types/common'
import type { QualityCheck } from '../types/commune'
import type { ProvinceScoreList, ScoreRequest, ScoreResponse, SensitivityResponse } from '../types/scoring'
import { api } from './api'

export async function fetchScores(request: ScoreRequest): Promise<ScoreResponse> {
  const response = await api.post<ScoreResponse>('/score', request)
  return response.data
}

export async function fetchProvinceScores(request: Omit<ScoreRequest, 'top_n'> = {}): Promise<ProvinceScoreList> {
  const response = await api.post<ProvinceScoreList>('/score/provinces', request)
  return response.data
}

export async function fetchSensitivity(request: ScoreRequest & { commune: string }): Promise<SensitivityResponse> {
  const response = await api.post<SensitivityResponse>('/sensitivity', request)
  return response.data
}

export async function fetchAllQualityChecks(): Promise<Page<QualityCheck>> {
  const response = await api.get<Page<QualityCheck>>('/quality')
  return response.data
}
