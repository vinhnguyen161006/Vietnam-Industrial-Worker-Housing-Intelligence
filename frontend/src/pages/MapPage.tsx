import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import StatusPanel from '../components/common/StatusPanel'
import ChoroplethLegend from '../components/map/ChoroplethLegend'
import ClusterLayer from '../components/map/ClusterLayer'
import CommuneLayer from '../components/map/CommuneLayer'
import { CHOROPLETH_CLASSES, classColor, NO_DATA_COLOR, SELECTED_STROKE } from '../components/map/choropleth'
import MapPitch from '../components/map/MapPitch'
import MarketPanel from '../components/map/MarketPanel'
import OutlineLayer from '../components/map/OutlineLayer'
import PlaceMarker, { type PlacePoint } from '../components/map/PlaceMarker'
import PlaceSearch from '../components/map/PlaceSearch'
import PointLayer from '../components/map/PointLayer'
import ProvinceMap from '../components/map/ProvinceMap'
import RoadTileLayer from '../components/map/RoadTileLayer'
import type { PathStyle } from '../components/map/mapStyle'
import { useAsync } from '../hooks/useAsync'
import { useAuth } from '../hooks/useAuth'
import { fetchCommuneGeoJson } from '../services/communeService'
import { fetchCompanyGeoJson, fetchPoiGeoJson } from '../services/marketService'
import { fetchParkGeoJson } from '../services/parkService'
import type { CommuneFeatureProperties } from '../types/commune'
import type { CompanyProperties, PoiCategory, PoiProperties } from '../types/market'
import { classIndex, quantileBreaks } from '../utils/classify'
import { FOCUS_PROVINCE } from '../utils/focus'
import { formatInteger } from '../utils/format'
import { POI_CATEGORIES, POI_CATEGORY_COLORS, POI_CATEGORY_LABELS, PRECISION_LABELS } from '../utils/labels'

export type MapLayer = 'population' | 'density'
type OverlayName = 'roads' | 'pois' | 'companies' | 'parks'

const LAYERS: { key: MapLayer; label: string; legend: string }[] = [
  { key: 'population', label: 'Dân số', legend: 'Dân số (người)' },
  { key: 'density', label: 'Mật độ dân số', legend: 'Mật độ (người/km²)' },
]

const OVERLAYS: { key: OverlayName; label: string; color: string }[] = [
  { key: 'roads', label: 'Đường phố, ngõ hẻm', color: '#c2410c' },
  { key: 'pois', label: 'Điểm quan tâm', color: '#2563eb' },
  { key: 'companies', label: 'Công ty', color: '#0f766e' },
  { key: 'parks', label: 'Khu công nghiệp', color: '#b45309' },
]

const ALL_OVERLAYS = OVERLAYS.map((item) => item.key)
const PARK_COLOR = '#b45309'
const POI_CLUSTER_COLOR = '#1d4ed8'
const COMPANY_CLUSTER_COLOR = '#0f766e'
const POI_COLOR_EXPRESSION: unknown[] = [
  'match',
  ['get', 'category'],
  ...POI_CATEGORIES.flatMap((category) => [category, POI_CATEGORY_COLORS[category]]),
  '#64748b',
]
const COMPANY_COLOR_EXPRESSION: unknown[] = ['match', ['get', 'location_precision'], 'park', '#5eb3a8', '#0f766e']

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

function parseList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (raw === null) return [...allowed]
  if (raw === 'none') return []
  return raw.split(',').filter((item): item is T => (allowed as readonly string[]).includes(item))
}

function serialiseList(values: string[], total: number): string | null {
  if (values.length === total) return null
  return values.length === 0 ? 'none' : values.join(',')
}

export default function MapPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const signedIn = useAuth().status === 'signed-in'
  const selectedCommune = searchParams.get('commune')
  const layerParam = searchParams.get('layer')
  const layer: MapLayer = LAYERS.some((item) => item.key === layerParam) ? (layerParam as MapLayer) : 'density'
  const layerInfo = LAYERS.find((item) => item.key === layer) ?? LAYERS[1]
  const overlays = parseList<OverlayName>(searchParams.get('overlays'), ALL_OVERLAYS)
  const categories = parseList<PoiCategory>(searchParams.get('categories'), POI_CATEGORIES)
  const [controlsOpen, setControlsOpen] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const [place, setPlace] = useState<PlacePoint | null>(null)
  const [extruded, setExtruded] = useState(false)

  const communes = useAsync(() => fetchCommuneGeoJson(FOCUS_PROVINCE), [])
  const pois = useAsync(() => (signedIn ? fetchPoiGeoJson() : Promise.resolve(null)), [signedIn])
  const companies = useAsync(() => (signedIn ? fetchCompanyGeoJson() : Promise.resolve(null)), [signedIn])
  const parks = useAsync(() => (signedIn ? fetchParkGeoJson(FOCUS_PROVINCE) : Promise.resolve(null)), [signedIn])

  const update = useCallback(
    (change: (next: URLSearchParams) => void) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        change(next)
        return next
      })
    },
    [setSearchParams],
  )
  const selectCommune = useCallback(
    (code: string | null) =>
      update((next) => {
        if (code) next.set('commune', code)
        else next.delete('commune')
      }),
    [update],
  )
  const selectPlace = useCallback((_province: string, code: string | null) => selectCommune(code), [selectCommune])
  const setLayer = useCallback(
    (value: MapLayer) =>
      update((next) => {
        if (value === 'density') next.delete('layer')
        else next.set('layer', value)
      }),
    [update],
  )
  const toggleOverlay = useCallback(
    (name: OverlayName) =>
      update((next) => {
        const updated = overlays.includes(name) ? overlays.filter((item) => item !== name) : ALL_OVERLAYS.filter((item) => item === name || overlays.includes(item))
        const value = serialiseList(updated, ALL_OVERLAYS.length)
        if (value === null) next.delete('overlays')
        else next.set('overlays', value)
      }),
    [update, overlays],
  )
  const toggleCategory = useCallback(
    (name: PoiCategory) =>
      update((next) => {
        const updated = categories.includes(name) ? categories.filter((item) => item !== name) : POI_CATEGORIES.filter((item) => item === name || categories.includes(item))
        const value = serialiseList(updated, POI_CATEGORIES.length)
        if (value === null) next.delete('categories')
        else next.set('categories', value)
      }),
    [update, categories],
  )

  const filteredPois = useMemo(
    () => (pois.data ? { ...pois.data, features: pois.data.features.filter((feature) => categories.includes(feature.properties.category)) } : null),
    [pois.data, categories],
  )

  const communeValue = useCallback(
    (item: CommuneFeatureProperties): number | null => (layer === 'population' ? item.population : item.population_density),
    [layer],
  )
  const communeFeatures = communes.data?.features ?? []
  const communeBreaks = useMemo(
    () => quantileBreaks(communeFeatures.map((f) => communeValue(f.properties)).filter((v): v is number => v !== null), CHOROPLETH_CLASSES),
    [communeFeatures, communeValue],
  )
  const hasNoData = communeFeatures.some((f) => communeValue(f.properties) === null)
  const communeStyle = useCallback(
    (item: CommuneFeatureProperties, selected: boolean): PathStyle => {
      const value = communeValue(item)
      const base: PathStyle =
        value === null
          ? { color: '#ffffff', weight: 0.8, fillColor: NO_DATA_COLOR, fillOpacity: 0.55 }
          : { color: '#ffffff', weight: 0.8, fillColor: classColor(classIndex(value, communeBreaks), communeBreaks.length + 1, 'teal'), fillOpacity: 0.62 }
      return selected ? { ...base, color: SELECTED_STROKE, weight: 2.5 } : base
    },
    [communeValue, communeBreaks],
  )
  const communeTooltip = useCallback(
    (item: CommuneFeatureProperties) => {
      const value = communeValue(item)
      return `<strong>${escapeHtml(item.commune_name)}</strong><br>${layerInfo.label}: ${value === null ? 'không có dữ liệu' : `≈${formatInteger(value)}`}`
    },
    [communeValue, layerInfo],
  )

  if (communes.loading) return <StatusPanel>Đang tải bản đồ...</StatusPanel>
  if (communes.error || !communes.data) {
    return (
      <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: communes.reload }}>
        Không tải được ranh giới xã, phường: {communes.error ?? 'không có dữ liệu'}
      </StatusPanel>
    )
  }

  const layerError = signedIn ? (pois.error ?? companies.error ?? parks.error) : null
  const on = (name: OverlayName) => signedIn && overlays.includes(name)

  return (
    <div className="absolute inset-0">
      <h1 className="sr-only">Bản đồ</h1>
      <ProvinceMap>
        <CommuneLayer
          data={communes.data}
          selectedCode={selectedCommune}
          onSelect={selectCommune}
          styleFor={communeStyle}
          tooltipFor={communeTooltip}
          extrudeBy={communeValue}
          extruded={extruded}
        />
        {communes.data.outline && <OutlineLayer geometry={communes.data.outline} color={SELECTED_STROKE} />}
        <MapPitch enabled={extruded} />
        <PlaceMarker place={place} />
        {on('roads') && <RoadTileLayer />}
        {on('pois') && filteredPois && (
          <ClusterLayer<PoiProperties>
            layerId="pois"
            data={filteredPois}
            colorBy={POI_COLOR_EXPRESSION}
            clusterColor={POI_CLUSTER_COLOR}
            renderPopup={(item) => (
              <div className="flex flex-col gap-0.5 text-xs">
                <p className="text-sm font-semibold">{item.name ?? 'Chưa có tên'}</p>
                <p>{POI_CATEGORY_LABELS[item.category]}</p>
                <p className="text-ink-600">{item.subtype.replace(/_/g, ' ')}</p>
              </div>
            )}
          />
        )}
        {on('companies') && companies.data && (
          <ClusterLayer<CompanyProperties>
            layerId="companies"
            data={companies.data}
            colorBy={COMPANY_COLOR_EXPRESSION}
            clusterColor={COMPANY_CLUSTER_COLOR}
            renderPopup={(item) => (
              <div className="flex flex-col gap-0.5 text-xs">
                <p className="text-sm font-semibold">{item.name}</p>
                {item.industry && <p className="line-clamp-4">{item.industry}</p>}
                <p className="text-ink-600">{PRECISION_LABELS[item.location_precision]}</p>
              </div>
            )}
          />
        )}
        {on('parks') && parks.data && (
          <PointLayer
            layerId="parks"
            data={parks.data}
            color={PARK_COLOR}
            radius={7}
            renderPopup={(item) => (
              <div className="flex flex-col gap-0.5 text-xs">
                <p className="text-sm font-semibold">KCN {item.name}</p>
                <p>Diện tích: {formatInteger(Number(item.area_ha))} ha</p>
                <p>Lấp đầy: {item.occupancy === null ? '—' : `${Math.round(Number(item.occupancy) * 100)}%`}</p>
              </div>
            )}
          />
        )}
      </ProvinceMap>

      {signedIn && (
        <section
          aria-label="Lớp bản đồ"
          className="absolute left-3 right-3 top-3 z-[1000] max-h-[calc(100%-12rem)] overflow-y-auto rounded-xl bg-white/95 shadow-lg backdrop-blur md:right-auto md:w-64"
        >
          <div className="px-3 pt-3">
            <PlaceSearch provinces={[]} onSelect={selectPlace} onPlace={setPlace} />
          </div>
          <button
            type="button"
            onClick={() => setControlsOpen((open) => !open)}
            aria-expanded={controlsOpen}
            className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-semibold text-ink-900"
          >
            Lớp dữ liệu
            <span aria-hidden="true" className="text-ink-400">
              {controlsOpen ? '▴' : '▾'}
            </span>
          </button>
          {controlsOpen && (
            <div className="flex flex-col gap-4 border-t border-ink-100 px-4 pb-4 pt-3">
              {layerError && <p className="text-xs text-red-600">Không tải được một số lớp: {layerError}</p>}
              <div role="radiogroup" aria-label="Tô màu xã, phường" className="flex flex-col gap-1">
                <p className="text-xs font-medium text-ink-600">Xã, phường theo</p>
                {LAYERS.map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-center gap-2 text-sm text-ink-800">
                    <input type="radio" name="map-layer" checked={layer === item.key} onChange={() => setLayer(item.key)} className="accent-brand-600" />
                    {item.label}
                  </label>
                ))}
              </div>
              <div className="flex flex-col gap-1.5 text-sm text-ink-800">
                {OVERLAYS.map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={overlays.includes(item.key)} onChange={() => toggleOverlay(item.key)} className="accent-brand-600" />
                    <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.label}
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={extruded} onChange={() => setExtruded((value) => !value)} className="accent-brand-600" />
                  Cột 3D theo {layerInfo.label.toLowerCase()}
                </label>
              </div>
              {overlays.includes('pois') && (
                <fieldset className="flex flex-col gap-1 text-sm text-ink-800">
                  <legend className="mb-1 text-xs font-medium text-ink-600">Nhóm điểm quan tâm</legend>
                  {POI_CATEGORIES.map((category) => (
                    <label key={category} className="flex cursor-pointer items-center gap-2">
                      <input type="checkbox" checked={categories.includes(category)} onChange={() => toggleCategory(category)} className="accent-brand-600" />
                      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: POI_CATEGORY_COLORS[category] }} />
                      {POI_CATEGORY_LABELS[category]}
                    </label>
                  ))}
                </fieldset>
              )}
              <ChoroplethLegend title={layerInfo.legend} breaks={communeBreaks} hasNoData={hasNoData} ramp="teal" format={formatInteger} />
            </div>
          )}
        </section>
      )}

      {signedIn && <MarketPanel communeCode={selectedCommune} onClose={() => selectCommune(null)} />}
    </div>
  )
}
