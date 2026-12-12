import type { DataSourceItem } from '../types/dataSource'
import { api } from './api'

export async function fetchDataSources(): Promise<DataSourceItem[]> {
  const response = await api.get<DataSourceItem[]>('/data-sources')
  return response.data
}
