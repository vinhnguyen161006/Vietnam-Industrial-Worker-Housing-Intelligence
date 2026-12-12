import type { DashboardOverview } from '../types/population'
import { api } from './api'

export async function fetchOverview(): Promise<DashboardOverview> {
  const response = await api.get<DashboardOverview>('/dashboard/overview')
  return response.data
}
