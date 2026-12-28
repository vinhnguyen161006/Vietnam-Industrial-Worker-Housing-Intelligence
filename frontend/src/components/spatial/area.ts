import type { AsyncState } from '../../hooks/useAsync'
import { runBuffer, runIsochrone } from '../../services/platformService'
import type { TravelMode } from '../../types/platform'
import { siteErrorText, type SiteParam } from '../../utils/sites'

export interface SiteArea {
  near_road?: string | null
  polygon: GeoJSON.Polygon | GeoJSON.MultiPolygon
  estimated_population: number | null
  poi_total: number
  poi_groups: Record<string, number>
  company_total: number
  company_industries: Record<string, number>
}

export const REACH_OPTIONS = [
  { key: 'radius', label: 'Theo bán kính' },
  { key: 'time', label: 'Theo thời gian' },
] as const

export async function loadArea(site: SiteParam, reach: { radius: number } | { mode: TravelMode; minutes: number }): Promise<SiteArea | null> {
  if (!site.point) return null
  if ('radius' in reach) return runBuffer({ point: site.point }, reach.radius)
  return (await runIsochrone({ point: site.point }, reach.mode)).bands.find((band) => band.minutes === reach.minutes) ?? null
}

export function siteError(site: SiteParam, state: AsyncState<unknown>): string | null {
  if (site.invalid) return 'Tọa độ trong đường dẫn không hợp lệ. Hãy chọn lại trên bản đồ.'
  if (!state.error) return null
  return siteErrorText(state.error, state.errorStatus)
}
