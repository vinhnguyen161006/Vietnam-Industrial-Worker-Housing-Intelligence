import type { Page } from '../types/common'
import type { DataSourceItem } from '../types/dataSource'
import type { ProvinceDetail, ProvinceFeatureCollection, ProvinceSummary } from '../types/province'
import { api } from './api'

export async function fetchDataSources(): Promise<DataSourceItem[]> {
  const response = await api.get<DataSourceItem[]>('/data-sources')
  return response.data
}

export async function fetchProvinces(): Promise<Page<ProvinceSummary>> {
  const response = await api.get<Page<ProvinceSummary>>('/provinces', { params: { page_size: 100 } })
  return response.data
}

export async function fetchProvince(provinceCode: string): Promise<ProvinceDetail> {
  const response = await api.get<ProvinceDetail>(`/provinces/${provinceCode}`)
  return response.data
}

export async function fetchProvinceGeoJson(): Promise<ProvinceFeatureCollection> {
  const response = await api.get<ProvinceFeatureCollection>('/geojson/provinces')
  return response.data
}
