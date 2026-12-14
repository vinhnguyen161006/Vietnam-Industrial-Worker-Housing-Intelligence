import type { LatLng, NearestPark, RoadRoute } from '../types/route'
import { api } from './api'

const ROUTE_URL = 'https://apis.wemap.asia/v2/route-api/route'
const ACCESS_TOKEN = import.meta.env.VITE_WEMAP_ACCESS_TOKEN as string | undefined

interface WemapRouteResponse {
  paths?: { distance: number; time: number; points: { coordinates: [number, number][] } }[]
}

export async function fetchNearestPark(communeCode: string): Promise<NearestPark> {
  const response = await api.get<NearestPark>(`/communes/${communeCode}/nearest-park`)
  return response.data
}

export async function fetchRoadRoute(from: LatLng, to: LatLng, signal?: AbortSignal): Promise<RoadRoute> {
  if (!ACCESS_TOKEN) throw new Error('Thiếu khóa truy cập WeMap')
  const params = new URLSearchParams({ profile: 'car', instructions: 'false', points_encoded: 'false', key: ACCESS_TOKEN })
  params.append('point', `${from.lat},${from.lng}`)
  params.append('point', `${to.lat},${to.lng}`)
  const response = await fetch(`${ROUTE_URL}?${params.toString()}`, { signal })
  if (response.status === 400) throw new Error('Điểm đại diện của xã hoặc KCN nằm xa đường bộ trên bản đồ, không dò được tuyến đường.')
  if (!response.ok) throw new Error(`Không tính được tuyến đường (HTTP ${response.status})`)
  const body = (await response.json()) as WemapRouteResponse
  const path = body.paths?.[0]
  if (!path) throw new Error('Không tìm thấy tuyến đường')
  return { distanceM: path.distance, durationS: path.time / 1000, coordinates: path.points.coordinates }
}
