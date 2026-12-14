import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import StatusPanel from '../components/common/StatusPanel'
import BoundaryLayer from '../components/map/BoundaryLayer'
import ChoroplethLegend from '../components/map/ChoroplethLegend'
import CommuneLayer from '../components/map/CommuneLayer'
import { CHOROPLETH_CLASSES, classColor, NO_DATA_COLOR, type Ramp, SELECTED_STROKE } from '../components/map/choropleth'
import MapInfoPanel from '../components/map/MapInfoPanel'
import MapPitch from '../components/map/MapPitch'
import OutlineLayer from '../components/map/OutlineLayer'
import PlaceMarker, { type PlacePoint } from '../components/map/PlaceMarker'
import PlaceSearch from '../components/map/PlaceSearch'
import PointLayer from '../components/map/PointLayer'
import ProvinceMap from '../components/map/ProvinceMap'
import RouteLayer from '../components/map/RouteLayer'
import type { PathStyle } from '../components/map/mapStyle'
import { useAsync } from '../hooks/useAsync'
import { useAuth } from '../hooks/useAuth'
import { fetchCommuneGeoJson } from '../services/communeService'
import { DEFAULT_DEMAND_PARAMS, fetchDemand, fetchHousingGeoJson, fetchParkGeoJson } from '../services/parkService'
import { fetchProvinceGeoJson } from '../services/provinceService'
import { fetchScores } from '../services/scoringService'
import type { CommuneFeatureCollection, CommuneFeatureProperties } from '../types/commune'
import type { ProvinceFeatureProperties } from '../types/province'
import type { RouteResult } from '../types/route'
import { classIndex, quantileBreaks } from '../utils/classify'
import { formatDecimal, formatInteger } from '../utils/format'
import { HOUSING_STATUS_LABELS } from '../utils/labels'

export type MapLayer = 'population' | 'density' | 'gap' | 'score'

export const LAYERS: { key: MapLayer; label: string; legend: string; ramp: Ramp; communeOnly: boolean }[] = [
  { key: 'population', label: 'Dân số', legend: 'Dân số (người)', ramp: 'teal', communeOnly: false },
  { key: 'density', label: 'Mật độ dân số', legend: 'Mật độ (người/km²)', ramp: 'teal', communeOnly: false },
  { key: 'gap', label: 'Thiếu hụt nhà ở', legend: 'Thiếu hụt nhà ở (người)', ramp: 'orange', communeOnly: true },
  { key: 'score', label: 'Điểm đầu tư', legend: 'Điểm đầu tư (0–100)', ramp: 'blue', communeOnly: true },
]

const PARK_COLOR = '#b45309'
const HOUSING_COLOR = '#7c3aed'
const OUTLINE: PathStyle = { color: '#7d8ba1', weight: 0.8, fillColor: '#ffffff', fillOpacity: 0.15 }

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

function fill(value: number | null, breaks: number[], ramp: Ramp, opacity = 0.8): PathStyle {
  if (value === null) return { color: '#ffffff', weight: 0.8, fillColor: NO_DATA_COLOR, fillOpacity: 0.7 }
  return { color: '#ffffff', weight: 0.8, fillColor: classColor(classIndex(value, breaks), breaks.length + 1, ramp), fillOpacity: opacity }
}

export default function MapPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const signedIn = useAuth().status === 'signed-in'
  const selectedCode = searchParams.get('province')
  const selectedCommune = searchParams.get('commune')
  const layerParam = searchParams.get('layer')
  const layer: MapLayer = signedIn && LAYERS.some((item) => item.key === layerParam) ? (layerParam as MapLayer) : 'density'
  const layerInfo = LAYERS.find((item) => item.key === layer) ?? LAYERS[1]
  const overlays = (searchParams.get('overlays') ?? 'parks,housing').split(',')
  const showParks = signedIn && overlays.includes('parks')
  const showHousing = signedIn && overlays.includes('housing')
  const hasProvince = selectedCode !== null
  const [controlsOpen, setControlsOpen] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const [route, setRoute] = useState<RouteResult | null>(null)
  const [place, setPlace] = useState<PlacePoint | null>(null)
  const [extruded, setExtruded] = useState(false)

  const boundaries = useAsync(fetchProvinceGeoJson, [])
  const communes = useAsync<CommuneFeatureCollection | null>(
    () => (selectedCode ? fetchCommuneGeoJson(selectedCode) : Promise.resolve(null)),
    [selectedCode],
    true,
  )
  const parkPoints = useAsync(
    () => (selectedCode && signedIn ? fetchParkGeoJson(selectedCode) : Promise.resolve(null)),
    [selectedCode, signedIn],
    true,
  )
  const housingPoints = useAsync(
    () => (selectedCode && signedIn ? fetchHousingGeoJson(selectedCode) : Promise.resolve(null)),
    [selectedCode, signedIn],
    true,
  )
  const demand = useAsync(
    () => (selectedCode && signedIn ? fetchDemand(selectedCode, DEFAULT_DEMAND_PARAMS) : Promise.resolve(null)),
    [selectedCode, signedIn],
    true,
  )
  const scores = useAsync(
    () => (selectedCode && signedIn ? fetchScores({ top_n: 400, province: selectedCode }) : Promise.resolve(null)),
    [selectedCode, signedIn],
    true,
  )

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

  const selectProvince = useCallback(
    (code: string | null) =>
      update((next) => {
        if (code) next.set('province', code)
        else next.delete('province')
        next.delete('commune')
      }),
    [update],
  )
  const selectCommune = useCallback(
    (code: string | null) =>
      update((next) => {
        if (code) next.set('commune', code)
        else next.delete('commune')
      }),
    [update],
  )
  const selectPlace = useCallback(
    (provinceCode: string, communeCode: string | null) =>
      update((next) => {
        next.set('province', provinceCode)
        if (communeCode) next.set('commune', communeCode)
        else next.delete('commune')
      }),
    [update],
  )
  const setLayer = useCallback(
    (value: MapLayer) =>
      update((next) => {
        if (value === 'density') next.delete('layer')
        else next.set('layer', value)
      }),
    [update],
  )
  const toggleOverlay = useCallback(
    (name: 'parks' | 'housing') =>
      update((next) => {
        const current = (next.get('overlays') ?? 'parks,housing').split(',').filter((item) => item && item !== 'none')
        const updated = current.includes(name) ? current.filter((item) => item !== name) : [...current, name]
        if (updated.length === 2) next.delete('overlays')
        else next.set('overlays', updated.length === 0 ? 'none' : updated.join(','))
      }),
    [update],
  )

  const gapByCommune = useMemo(
    () => new Map((demand.data?.communes ?? []).map((item) => [item.commune_code, item.allocated_gap])),
    [demand.data],
  )
  const scoreByCommune = useMemo(
    () => new Map((scores.data?.items ?? []).map((item) => [item.commune_code, item])),
    [scores.data],
  )
  const parkDemand = useMemo(() => new Map((demand.data?.parks ?? []).map((item) => [item.park_code, item])), [demand.data])

  const provinceValue = useCallback(
    (item: ProvinceFeatureProperties): number | null => {
      if (layer === 'population') return item.population
      if (layer === 'density') return item.population_density
      return null
    },
    [layer],
  )
  const communeValue = useCallback(
    (item: CommuneFeatureProperties): number | null => {
      if (layer === 'population') return item.population
      if (layer === 'density') return item.population_density
      if (layer === 'gap') return demand.data?.status === 'ok' ? (gapByCommune.get(item.commune_code) ?? 0) : null
      return scoreByCommune.get(item.commune_code)?.score ?? null
    },
    [layer, demand.data, gapByCommune, scoreByCommune],
  )

  const provinceFeatures = boundaries.data?.features ?? []
  const communeFeatures = communes.data?.features ?? []
  const showCommunes = selectedCode !== null && communeFeatures.length > 0
  const hasOutline = Boolean(communes.data?.outline)
  const provinceBreaks = useMemo(
    () => quantileBreaks(provinceFeatures.map((f) => provinceValue(f.properties)).filter((v): v is number => v !== null), CHOROPLETH_CLASSES),
    [provinceFeatures, provinceValue],
  )
  const communeBreaks = useMemo(
    () => quantileBreaks(communeFeatures.map((f) => communeValue(f.properties)).filter((v): v is number => v !== null), CHOROPLETH_CLASSES),
    [communeFeatures, communeValue],
  )
  const communeHasData = communeFeatures.some((f) => communeValue(f.properties) !== null)
  const legendFromCommunes = showCommunes && (layerInfo.communeOnly || communeHasData)
  const legendBreaks = legendFromCommunes ? communeBreaks : provinceBreaks
  const legendNoData = legendFromCommunes
    ? communeFeatures.some((f) => communeValue(f.properties) === null)
    : provinceFeatures.some((f) => provinceValue(f.properties) === null)

  const provinceStyle = useCallback(
    (item: ProvinceFeatureProperties, selected: boolean): PathStyle => {
      if (selected && showCommunes) return { color: SELECTED_STROKE, weight: hasOutline ? 0 : 3, fillOpacity: 0 }
      const base = layerInfo.communeOnly ? OUTLINE : fill(provinceValue(item), provinceBreaks, layerInfo.ramp, 0.75)
      return selected ? { ...base, color: SELECTED_STROKE, weight: 2.5 } : base
    },
    [layerInfo, provinceValue, provinceBreaks, showCommunes, hasOutline],
  )
  const communeStyle = useCallback(
    (item: CommuneFeatureProperties, selected: boolean): PathStyle => {
      const base = fill(communeValue(item), communeBreaks, layerInfo.ramp, 0.82)
      return selected ? { ...base, color: SELECTED_STROKE, weight: 2.5 } : base
    },
    [communeValue, communeBreaks, layerInfo],
  )
  const format = layer === 'score' ? (value: number) => formatDecimal(Math.round(value * 10) / 10) : formatInteger
  const provinceTooltip = useCallback(
    (item: ProvinceFeatureProperties) => {
      const value = provinceValue(item)
      const line = value === null ? '' : `<br>${layerInfo.label}: ${format(value)}`
      return `<strong>${escapeHtml(item.province_name)}</strong>${line}`
    },
    [provinceValue, layerInfo, format],
  )
  const communeTooltip = useCallback(
    (item: CommuneFeatureProperties) => {
      const value = communeValue(item)
      return `<strong>${escapeHtml(item.commune_name)}</strong><br>${layerInfo.label}: ${value === null ? 'không có dữ liệu' : format(value)}`
    },
    [communeValue, layerInfo, format],
  )

  if (boundaries.loading) return <StatusPanel>Đang tải bản đồ...</StatusPanel>
  if (boundaries.error || !boundaries.data) {
    return (
      <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: boundaries.reload }}>
        Không tải được ranh giới tỉnh: {boundaries.error ?? 'không có dữ liệu'}
      </StatusPanel>
    )
  }

  const needsLocality = layerInfo.communeOnly && !hasProvince

  return (
    <div className="absolute inset-0">
      <h1 className="sr-only">Bản đồ</h1>
      <ProvinceMap>
        <BoundaryLayer
          data={boundaries.data}
          getId={(item) => item.province_code}
          selectedId={selectedCode}
          onSelect={selectProvince}
          styleFor={provinceStyle}
          tooltipFor={provinceTooltip}
          raiseSelected={!showCommunes}
        />
        {showCommunes && communes.data && (
          <CommuneLayer
            key={selectedCode}
            data={communes.data}
            selectedCode={selectedCommune}
            onSelect={selectCommune}
            styleFor={communeStyle}
            tooltipFor={communeTooltip}
            extrudeBy={communeValue}
            extruded={extruded}
          />
        )}
        {showCommunes && communes.data?.outline && <OutlineLayer key={`outline-${selectedCode}`} geometry={communes.data.outline} color={SELECTED_STROKE} />}
        <MapPitch enabled={extruded && showCommunes} />
        <RouteLayer coordinates={route && route.communeCode === selectedCommune ? route.road.coordinates : null} />
        <PlaceMarker place={place} />
        {showParks && parkPoints.data && (
          <PointLayer
            layerId="parks"
            data={parkPoints.data}
            color={PARK_COLOR}
            radius={6}
            renderPopup={(item) => {
              const park = parkDemand.get(String(item.park_code))
              return (
                <div className="flex flex-col gap-0.5 text-xs">
                  <p className="text-sm font-semibold">KCN {item.name}</p>
                  <p>Diện tích: {formatInteger(Number(item.area_ha))} ha</p>
                  <p>Lấp đầy: {item.occupancy === null ? '—' : `${Math.round(Number(item.occupancy) * 100)}%`}</p>
                  {park && <p>Lao động: ≈{formatInteger(park.workers)}</p>}
                  {park && <p>Thiếu chỗ ở: ≈{formatInteger(park.gap)} người</p>}
                </div>
              )
            }}
          />
        )}
        {showHousing && housingPoints.data && (
          <PointLayer
            layerId="housing"
            data={housingPoints.data}
            color={HOUSING_COLOR}
            radius={6}
            renderPopup={(item) => (
              <div className="flex flex-col gap-0.5 text-xs">
                <p className="text-sm font-semibold">{item.name}</p>
                <p>{formatInteger(Number(item.units))} căn</p>
                <p>{HOUSING_STATUS_LABELS[String(item.status)] ?? item.status}</p>
              </div>
            )}
          />
        )}
      </ProvinceMap>

      {signedIn && (
        <section
          aria-label="Lớp bản đồ"
          className="absolute left-3 right-3 top-3 z-[1000] rounded-xl bg-white/95 shadow-lg backdrop-blur md:right-auto md:w-64"
        >
          <div className="px-3 pt-3">
            <PlaceSearch provinces={provinceFeatures.map((f) => f.properties)} onSelect={selectPlace} onPlace={setPlace} />
          </div>
          <button
            type="button"
            onClick={() => setControlsOpen((open) => !open)}
            aria-expanded={controlsOpen}
            className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-semibold text-ink-900"
          >
            {layerInfo.label}
            <span aria-hidden="true" className="text-ink-400">
              {controlsOpen ? '▴' : '▾'}
            </span>
          </button>
          {controlsOpen && (
            <div className="flex flex-col gap-4 border-t border-ink-100 px-4 pb-4 pt-3">
              <div role="radiogroup" aria-label="Chỉ số" className="flex flex-col gap-1">
                {LAYERS.map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-center gap-2 text-sm text-ink-800">
                    <input
                      type="radio"
                      name="map-layer"
                      checked={layer === item.key}
                      onChange={() => setLayer(item.key)}
                      className="accent-brand-600"
                    />
                    {item.label}
                  </label>
                ))}
              </div>
              <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
                Khu vực
                <select
                  value={selectedCode ?? ''}
                  onChange={(event) => selectProvince(event.target.value || null)}
                  className="rounded-md border border-ink-200 bg-white px-2 py-1.5 text-sm text-ink-900"
                >
                  <option value="">Toàn quốc</option>
                  {provinceFeatures
                    .map((f) => f.properties)
                    .sort((a, b) => a.province_name.localeCompare(b.province_name, 'vi'))
                    .map((item) => (
                      <option key={item.province_code} value={item.province_code}>
                        {item.province_name}
                      </option>
                    ))}
                </select>
              </label>
              {hasProvince && (
                <div className="flex flex-col gap-1.5 text-sm text-ink-800">
                  <OverlayToggle color={PARK_COLOR} checked={showParks} onChange={() => toggleOverlay('parks')}>
                    Khu công nghiệp
                  </OverlayToggle>
                  <OverlayToggle color={HOUSING_COLOR} checked={showHousing} onChange={() => toggleOverlay('housing')}>
                    Nhà ở công nhân
                  </OverlayToggle>
                  {communeFeatures.length > 0 && (
                    <label className="flex cursor-pointer items-center gap-2">
                      <input type="checkbox" checked={extruded} onChange={() => setExtruded((value) => !value)} className="accent-brand-600" />
                      Cột 3D theo {layerInfo.label.toLowerCase()}
                    </label>
                  )}
                </div>
              )}
              {needsLocality ? (
                <p className="text-xs text-ink-600">Chọn một tỉnh, thành phố để xem lớp này.</p>
              ) : (
                <ChoroplethLegend
                  title={layerInfo.legend}
                  breaks={legendBreaks}
                  hasNoData={legendNoData}
                  ramp={layerInfo.ramp}
                  format={format}
                />
              )}
            </div>
          )}
        </section>
      )}

      {signedIn && (
        <MapInfoPanel
          provinces={provinceFeatures.map((f) => f.properties)}
          layer={layer}
          provinceCode={selectedCode}
          communeCode={selectedCommune}
          communes={communeFeatures.map((f) => f.properties)}
          demand={demand.data}
          scores={scores.data}
          onSelectProvince={selectProvince}
          onSelectCommune={selectCommune}
          route={route}
          onRoute={setRoute}
        />
      )}
    </div>
  )
}

function OverlayToggle({ color, checked, onChange, children }: { color: string; checked: boolean; onChange: () => void; children: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={checked} onChange={onChange} className="accent-brand-600" />
      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      {children}
    </label>
  )
}
