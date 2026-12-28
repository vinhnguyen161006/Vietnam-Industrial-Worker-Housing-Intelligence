import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import type { LatLng } from '../types/market'
import type { TravelMode } from '../types/platform'
import { formatDecimal, formatInteger } from './format'

export const SITE_KEYS = ['a', 'b'] as const
export type SiteKey = (typeof SITE_KEYS)[number]
export const SITE_LABELS: Record<SiteKey, string> = { a: 'Vị trí A', b: 'Vị trí B' }
export const SITE_COLORS: Record<SiteKey, string> = { a: '#1d4ed8', b: '#c2410c' }
export const TRAVEL_MODES = [
  { key: 'walk', label: 'Đi bộ' },
  { key: 'motorbike', label: 'Xe máy' },
] as const satisfies readonly { key: TravelMode; label: string }[]
export const TRAVEL_MINUTES = [5, 10, 15] as const
export const TRAVEL_PARAM = 'travel'
export const SITE_RADII = [1, 3, 5, 10] as const

export interface SiteParam {
  raw: string | null
  point: LatLng | null
  invalid: boolean
}

export function formatSite(point: LatLng): string {
  return `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`
}

export function parseSite(raw: string | null): SiteParam {
  if (!raw) return { raw: null, point: null, invalid: false }
  const match = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(raw)
  const point = match ? { lat: Number(match[1]), lng: Number(match[2]) } : null
  if (!point || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return { raw, point: null, invalid: true }
  return { raw, point, invalid: false }
}

export function useSites(modeParam = 'mode') {
  const [params, setParams] = useSearchParams()
  const rawA = params.get('a')
  const rawB = params.get('b')
  const sites = useMemo<Record<SiteKey, SiteParam>>(() => ({ a: parseSite(rawA), b: parseSite(rawB) }), [rawA, rawB])
  const requested = Number(params.get('r'))
  const radius = SITE_RADII.find((value) => value === requested) ?? 3

  const mode = TRAVEL_MODES.find((item) => item.key === params.get(modeParam))?.key ?? 'motorbike'
  const requestedMinutes = Number(params.get('t'))
  const minutes = TRAVEL_MINUTES.find((value) => value === requestedMinutes) ?? 10
  const byTime = params.get('by') === 'time'

  const setParam = useCallback(
    (key: string, value: string | null) =>
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous)
          if (value === null) copy.delete(key)
          else copy.set(key, value)
          return copy
        },
        { replace: true },
      ),
    [setParams],
  )
  const setSite = useCallback((key: SiteKey, point: LatLng | null) => setParam(key, point && formatSite(point)), [setParam])
  const clearSites = useCallback(
    () =>
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous)
          SITE_KEYS.forEach((key) => copy.delete(key))
          return copy
        },
        { replace: true },
      ),
    [setParams],
  )
  const swapSites = useCallback(
    () =>
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous)
          const [a, b] = [copy.get('a'), copy.get('b')]
          if (a && b) {
            copy.set('a', b)
            copy.set('b', a)
          }
          return copy
        },
        { replace: true },
      ),
    [setParams],
  )
  const setRadius = useCallback((value: number) => setParam('r', String(value)), [setParam])
  return { sites, radius, mode, minutes, byTime, setSite, clearSites, swapSites, setRadius, setParam, params }
}

const EARTH_KM = 6371

export function distanceKm(from: LatLng, to: LatLng): number {
  const toRadians = (value: number) => (value * Math.PI) / 180
  const dLat = toRadians(to.lat - from.lat)
  const dLng = toRadians(to.lng - from.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h))
}

export function formatDistance(metres: number): string {
  return metres < 1000 ? `${formatInteger(metres)} m` : `${formatDecimal(Math.round(metres / 100) / 10)} km`
}

export function formatMinutes(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes))
  if (rounded < 60) return `${rounded} phút`
  return rounded % 60 === 0 ? `${rounded / 60} giờ` : `${Math.floor(rounded / 60)} giờ ${rounded % 60} phút`
}

export function sitesOnly(params: URLSearchParams, modeParam = TRAVEL_PARAM): URLSearchParams {
  const next = new URLSearchParams()
  for (const key of ['a', 'b', 'r', 'by', 't']) {
    const value = params.get(key)
    if (value) next.set(key, value)
  }
  const mode = params.get(modeParam)
  if (mode) next.set('mode', mode)
  return next
}

export function mapToolLink(tool: string, shared: URLSearchParams): string {
  const next = new URLSearchParams(shared)
  const mode = next.get('mode')
  next.delete('mode')
  if (mode) next.set(TRAVEL_PARAM, mode)
  next.set('tool', tool)
  return `/map?${next}`
}

export function legacyToolLink(params: URLSearchParams): string {
  const next = new URLSearchParams(params)
  const view = next.get('view') ?? 'buffer'
  next.delete('view')
  if (view === 'isochrone') next.set('by', 'time')
  return mapToolLink(view === 'buffer' || view === 'isochrone' ? 'reach' : view, next)
}

export function reportLink(params: URLSearchParams, extra: Record<string, string> = {}): string {
  const next = new URLSearchParams()
  for (const key of ['a', 'b', 'r', 'mode']) {
    const value = params.get(key)
    if (value) next.set(key, value)
  }
  Object.entries(extra).forEach(([key, value]) => next.set(key, value))
  return `/report?${next}`
}

export function siteErrorText(message: string, status: number | null): string {
  if (status === 422 && message.startsWith('Outside the road')) return 'Vị trí này nằm ngoài vùng bản đồ. Hãy chọn điểm gần Đồng Nai hơn.'
  if (status !== 422) return `Không tính được: ${message}`
  return 'Vị trí này nằm ngoài Đồng Nai. Hãy chọn điểm khác.'
}
