import { useAsync } from './useAsync'
import { fetchCommuneGeoJson } from '../services/communeService'
import type { CommuneFeatureCollection } from '../types/commune'
import { FOCUS_PROVINCE } from '../utils/focus'

let cached: Promise<CommuneFeatureCollection> | null = null

export function useCommuneGeoJson() {
  return useAsync(() => {
    cached ??= fetchCommuneGeoJson(FOCUS_PROVINCE).catch((error: unknown) => {
      cached = null
      throw error
    })
    return cached
  }, [])
}
