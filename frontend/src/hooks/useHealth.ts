import { fetchHealth } from '../services/healthService'
import type { HealthResponse } from '../types/health'
import { useAsync, type AsyncState } from './useAsync'

export function useHealth(): AsyncState<HealthResponse> {
  return useAsync(fetchHealth, [])
}
