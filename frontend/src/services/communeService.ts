import type { Page } from '../types/common'
import type { CommuneDetail, CommuneFeatureCollection, CommuneSummary, QualityCheck } from '../types/commune'
import { api } from './api'

export async function fetchCommunes(provinceCode: string): Promise<Page<CommuneSummary>> {
  const response = await api.get<Page<CommuneSummary>>('/communes', {
    params: { province: provinceCode, page_size: 500 },
  })
  return response.data
}

export async function searchCommunes(query: string, limit = 8, provinceCode?: string): Promise<Page<CommuneSummary>> {
  const response = await api.get<Page<CommuneSummary>>('/communes', {
    params: { q: query, page_size: limit, sort: 'name', province: provinceCode },
  })
  return response.data
}

export async function fetchCommune(communeCode: string): Promise<CommuneDetail> {
  const response = await api.get<CommuneDetail>(`/communes/${communeCode}`)
  return response.data
}

export async function fetchCommuneGeoJson(provinceCode: string): Promise<CommuneFeatureCollection> {
  const response = await api.get<CommuneFeatureCollection>('/geojson/communes', {
    params: { province: provinceCode, outline: true },
  })
  return response.data
}

export async function fetchQualityChecks(scope: string): Promise<Page<QualityCheck>> {
  const response = await api.get<Page<QualityCheck>>('/quality', { params: { scope } })
  return response.data
}
