import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import StatusPanel from '../components/common/StatusPanel'
import ChoroplethLegend from '../components/map/ChoroplethLegend'
import ClusterLayer from '../components/map/ClusterLayer'
import { spreadStacked } from '../utils/spreadPoints'
import CommuneLayer from '../components/map/CommuneLayer'
import { CHOROPLETH_CLASSES, classColor, NO_DATA_COLOR, SELECTED_STROKE } from '../components/map/choropleth'
import { ActiveTool, MapToolbar, readTool } from '../components/map/MapTools'
import MeasureTool from '../components/map/MeasureTool'
import MapDetails, { type Selection } from '../components/map/MapDetails'
import MapPitch from '../components/map/MapPitch'
import OutlineLayer from '../components/map/OutlineLayer'
import PointLayer from '../components/map/PointLayer'
import PlaceMarker, { type PlacePoint } from '../components/map/PlaceMarker'
import ProvinceMap from '../components/map/ProvinceMap'
import RoadTileLayer from '../components/map/RoadTileLayer'
import type { PathStyle } from '../components/map/mapStyle'
import type { MapFill, MapToolKey } from '../components/map/ToolShell'
import { useAsync } from '../hooks/useAsync'
import { useCommuneGeoJson } from '../hooks/useCommuneGeoJson'
import { fetchCompanyGeoJson, fetchPoiGeoJson } from '../services/marketService'
import { DEFAULT_DEMAND_PARAMS, fetchDemand, fetchHousingGeoJson, fetchParkGeoJson } from '../services/parkService'
import { TargetGroupSelect } from '../components/spatial/controls'
import { fetchOverview, runMarketGap } from '../services/platformService'
import type { CommuneFeatureProperties } from '../types/commune'
import { INDUSTRIES, POI_GROUPS, ROAD_CLASSES, type CompanyProperties, type IndustryCode, type LatLng, type PoiGroup, type PoiProperties, type RoadClass } from '../types/market'
import { classIndex, quantileBreaks } from '../utils/classify'
import { downloadCsv } from '../utils/csv'
import { FOCUS_PROVINCE } from '../utils/focus'
import { formatDecimal, formatInteger } from '../utils/format'
import { DEFAULT_TARGET_GROUP, parseWeights } from '../utils/gapText'
import { distanceKm, formatDistance, formatSite } from '../utils/sites'
import { HOUSING_STATUS_LABELS, INDUSTRY_COLORS, INDUSTRY_LABELS, POI_GROUP_COLORS, POI_GROUP_LABELS, ROAD_CLASS_COLORS, ROAD_CLASS_LABELS } from '../utils/labels'

type LayerName = 'province' | 'communes' | 'population' | 'roads' | 'pois' | 'companies'
type ColorMode = 'population' | 'density' | 'market' | 'gap'

const LAYERS: { key: LayerName; label: string }[] = [
  { key: 'province', label: 'Ranh giới tỉnh' },
  { key: 'communes', label: 'Ranh giới xã, phường' },
  { key: 'population', label: 'Dân số' },
  { key: 'roads', label: 'Đường phố, ngõ hẻm' },
  { key: 'pois', label: 'Điểm quan tâm' },
  { key: 'companies', label: 'Doanh nghiệp' },
]
const MODES: { key: ColorMode; label: string; legend: string }[] = [
  { key: 'density', label: 'Mật độ dân số', legend: 'Mật độ (người/km²)' },
  { key: 'population', label: 'Dân số', legend: 'Dân số (người)' },
  { key: 'market', label: 'Khoảng trống thị trường', legend: 'Điểm khoảng trống (0 đến 100)' },
  { key: 'gap', label: 'Thiếu chỗ ở công nhân (mở rộng)', legend: 'Thiếu chỗ ở (người, ước tính)' },
]
const HOUSING_COLOR = '#db2777'
const PARK_COLOR = '#c2410c'

const POI_COLOR_EXPRESSION: unknown[] = ['match', ['get', 'category'], ...POI_GROUPS.flatMap((group) => [group, POI_GROUP_COLORS[group]]), '#64748b']
const COMPANY_COLOR_EXPRESSION: unknown[] = ['match', ['get', 'industry_code'], ...INDUSTRIES.flatMap((code) => [code, INDUSTRY_COLORS[code]]), '#94a3b8']

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

function parseList<T extends string>(raw: string | null, allowed: readonly T[], defaultAll = true): T[] {
  if (raw === null) return defaultAll ? [...allowed] : []
  if (raw === 'none') return []
  return raw.split(',').filter((item): item is T => (allowed as readonly string[]).includes(item))
}

function serialise(values: string[], total: number, defaultAll: boolean): string | null {
  if (defaultAll ? values.length === total : values.length === 0) return null
  return values.length === 0 ? 'none' : values.join(',')
}

function readSelection(params: URLSearchParams): Selection | null {
  for (const kind of SELECTION_KINDS) {
    const id = params.get(kind)
    if (id) return { kind, id }
  }
  return null
}

const SELECTION_KINDS = ['commune', 'poi', 'company', 'road'] as const
const COMMUNE_TOOLS: MapToolKey[] = ['suggest', 'gap', 'density']

export default function MapPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const selection = readSelection(searchParams)
  const layers = parseList<LayerName>(searchParams.get('layers'), LAYERS.map((item) => item.key))
  const groups = parseList<PoiGroup>(searchParams.get('groups'), POI_GROUPS, false)
  const industries = parseList<IndustryCode>(searchParams.get('industries'), INDUSTRIES, false)
  const roadClasses = parseList<RoadClass>(searchParams.get('classes'), ROAD_CLASSES)
  const modeParam = searchParams.get('mode')
  const mode: ColorMode = MODES.find((item) => item.key === modeParam)?.key ?? 'density'
  const targetGroup = searchParams.get('group') ?? DEFAULT_TARGET_GROUP
  const housingOn = searchParams.get('ext') === 'housing'
  const parksOn = searchParams.get('parks') === '1'
  const modeInfo = MODES.find((item) => item.key === mode) ?? MODES[0]
  const [panelOpen, setPanelOpen] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const [place, setPlace] = useState<PlacePoint | null>(null)
  const [extruded, setExtruded] = useState(false)
  const [multi, setMulti] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const tool = readTool(searchParams.get('tool'))
  const [fill, setFill] = useState<MapFill | null>(null)
  const [measure, setMeasure] = useState<LatLng[]>([])
  const measured = measure.slice(1).reduce((sum, point, index) => sum + distanceKm(measure[index], point), 0)

  const communes = useCommuneGeoJson()
  const pois = useAsync(fetchPoiGeoJson, [])
  const companies = useAsync(fetchCompanyGeoJson, [])
  const overview = useAsync(fetchOverview, [])
  const parks = useAsync(() => (parksOn ? fetchParkGeoJson(FOCUS_PROVINCE) : Promise.resolve(null)), [parksOn])
  const housing = useAsync(() => (housingOn ? fetchHousingGeoJson(FOCUS_PROVINCE) : Promise.resolve(null)), [housingOn])
  const demand = useAsync(() => (mode === 'gap' ? fetchDemand(DEFAULT_DEMAND_PARAMS) : Promise.resolve(null)), [mode === 'gap'])
  const market = useAsync(() => (mode === 'market' ? runMarketGap([targetGroup], parseWeights(null)) : Promise.resolve(null)), [mode === 'market', targetGroup], true)
  const marketByCommune = useMemo(() => new Map((market.data?.rows ?? []).map((row) => [row.commune_code, row.score])), [market.data])
  const gapByCommune = useMemo(() => new Map((demand.data?.communes ?? []).map((item) => [item.commune_code, item.allocated_gap])), [demand.data])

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
  const select = useCallback(
    (kind: Selection['kind'] | null, id?: string | number) => {
      if (kind && tool && !(COMMUNE_TOOLS.includes(tool) && kind === 'commune')) return
      setPlace(null)
      update((next) => {
        SELECTION_KINDS.forEach((name) => next.delete(name))
        if (kind && id !== undefined) next.set(kind, String(id))
      })
    },
    [update, tool],
  )
  const setTool = useCallback(
    (next: MapToolKey | null, point?: LatLng) => {
      setMeasure([])
      if (next && next !== 'measure') setPlace(null)
      update((params) => {
        if (next === null) params.delete('tool')
        else params.set('tool', next)
        if (next && next !== 'measure') SELECTION_KINDS.filter((kind) => kind !== 'commune' || !COMMUNE_TOOLS.includes(next)).forEach((name) => params.delete(name))
        if (point) params.set(next === 'route' ? 'b' : 'a', formatSite(point))
      })
    },
    [update],
  )
  const togglePicked = useCallback(
    (code: string) => setPicked((previous) => (previous.includes(code) ? previous.filter((item) => item !== code) : previous.length >= 4 ? previous : [...previous, code])),
    [],
  )
  const onCommuneClick = useCallback(
    (code: string) => {
      if (multi && tool === null) togglePicked(code)
      else select('commune', code)
    },
    [multi, tool, togglePicked, select],
  )
  const toggleIn = useCallback(
    <T extends string>(param: string, current: T[], all: readonly T[], value: T, defaultAll = true) =>
      update((next) => {
        const updated = current.includes(value) ? current.filter((item) => item !== value) : all.filter((item) => item === value || current.includes(item))
        const serialised = serialise(updated, all.length, defaultAll)
        if (serialised === null) next.delete(param)
        else next.set(param, serialised)
      }),
    [update],
  )
  const setAll = useCallback(
    (param: string, values: readonly string[]) =>
      update((next) => {
        if (values.length === 0) next.delete(param)
        else next.set(param, values.join(','))
      }),
    [update],
  )
  const resetFilters = useCallback(
    () =>
      update((next) => {
        ;['layers', 'groups', 'industries', 'classes', 'mode', 'ext', 'parks', 'group'].forEach((name) => next.delete(name))
      }),
    [update],
  )

  const on = (name: LayerName) => layers.includes(name)
  const spreadPois = useMemo(() => (pois.data ? spreadStacked(pois.data) : null), [pois.data])
  const spreadCompanies = useMemo(() => (companies.data ? spreadStacked(companies.data) : null), [companies.data])
  const visiblePois = useMemo(
    () => (spreadPois ? { ...spreadPois, features: spreadPois.features.filter((feature) => groups.includes(feature.properties.category)) } : null),
    [spreadPois, groups],
  )
  const visibleCompanies = useMemo(
    () => (spreadCompanies ? { ...spreadCompanies, features: spreadCompanies.features.filter((feature) => industries.includes(feature.properties.industry_code)) } : null),
    [spreadCompanies, industries],
  )
  const exportPois = useMemo(() => (pois.data ? pois.data.features.filter((feature) => groups.includes(feature.properties.category)) : []), [pois.data, groups])
  const exportCompanies = useMemo(
    () => (companies.data ? companies.data.features.filter((feature) => industries.includes(feature.properties.industry_code)) : []),
    [companies.data, industries],
  )
  const shownPoints = (on('pois') ? exportPois.length : 0) + (on('companies') ? exportCompanies.length : 0)

  const communeValue = useCallback(
    (item: CommuneFeatureProperties): number | null => {
      if (fill) return fill.values[item.commune_code] ?? null
      if (mode === 'market') return marketByCommune.get(item.commune_code) ?? null
      if (mode === 'gap') return gapByCommune.get(item.commune_code) ?? null
      return mode === 'population' ? item.population : item.population_density
    },
    [fill, mode, gapByCommune, marketByCommune],
  )
  const features = communes.data?.features ?? []
  const breaks = useMemo(
    () => quantileBreaks(features.map((f) => communeValue(f.properties)).filter((v): v is number => v !== null), CHOROPLETH_CLASSES),
    [features, communeValue],
  )
  const hasNoData = features.some((f) => communeValue(f.properties) === null)
  const filled = fill !== null || on('population')
  const communeStyle = useCallback(
    (item: CommuneFeatureProperties, selected: boolean): PathStyle => {
      const value = communeValue(item)
      const marked = selected || picked.includes(item.commune_code)
      let fillColor = NO_DATA_COLOR
      let fillOpacity = 0.01
      if (filled) {
        fillOpacity = value === null ? 0.5 : 0.62
        if (value !== null) fillColor = classColor(classIndex(value, breaks), breaks.length + 1, fill?.ramp ?? 'teal')
      }
      return { color: marked ? SELECTED_STROKE : on('communes') || filled ? '#ffffff' : 'rgba(255,255,255,0)', weight: marked ? 2.5 : on('communes') ? 0.9 : 0.5, fillColor, fillOpacity }
    },
    [communeValue, breaks, fill, filled, picked, layers],
  )
  const communeTooltip = useCallback(
    (item: CommuneFeatureProperties) => {
      const value = communeValue(item)
      return `<strong>${escapeHtml(item.commune_name)}</strong><br>${fill?.title ?? modeInfo.label}: ${value === null ? 'không có dữ liệu' : fill ? fill.format(value) : mode === 'market' ? formatDecimal(value) : `≈${formatInteger(value)}`}`
    },
    [communeValue, fill, modeInfo, mode],
  )

  function exportCsv() {
    const poiRows = on('pois') ? exportPois.map((f) => ['Điểm quan tâm', f.properties.id, f.properties.name, POI_GROUP_LABELS[f.properties.category], f.properties.subtype, f.geometry.coordinates[1], f.geometry.coordinates[0]]) : []
    const companyRows = on('companies') ? exportCompanies.map((f) => ['Doanh nghiệp', f.properties.id, f.properties.name, INDUSTRY_LABELS[f.properties.industry_code], f.properties.industry ?? '', f.geometry.coordinates[1], f.geometry.coordinates[0]]) : []
    downloadCsv('ban-do-du-lieu.csv', ['Loại', 'Mã', 'Tên', 'Nhóm', 'Mô tả', 'Vĩ độ', 'Kinh độ'], [...poiRows, ...companyRows])
  }

  if (communes.loading) return <StatusPanel>Đang tải bản đồ...</StatusPanel>
  if (communes.error || !communes.data) {
    return (
      <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: communes.reload }}>
        Không tải được ranh giới xã, phường: {communes.error ?? 'không có dữ liệu'}
      </StatusPanel>
    )
  }

  const layerError = pois.error ?? companies.error ?? parks.error ?? housing.error ?? demand.error ?? market.error
  const counts = {
    groups: Object.fromEntries((overview.data?.poi_groups ?? []).map((item) => [item.code, item.count])),
    industries: Object.fromEntries((overview.data?.industries ?? []).map((item) => [item.code, item.count])),
  }

  return (
    <div className="absolute inset-0">
      <h1 className="sr-only">Bản đồ</h1>
      <ProvinceMap sidePadding>
        {(on('communes') || filled) && (
          <CommuneLayer
            data={communes.data}
            selectedCode={selection?.kind === 'commune' ? selection.id : null}
            onSelect={onCommuneClick}
            styleFor={communeStyle}
            tooltipFor={communeTooltip}
            extrudeBy={communeValue}
            extruded={extruded && filled}
          />
        )}
        {on('province') && communes.data.outline && <OutlineLayer geometry={communes.data.outline} color={SELECTED_STROKE} />}
        <MapPitch enabled={extruded && filled} />
        <PlaceMarker place={place} />
        {tool === 'measure' && <MeasureTool points={measure} onAdd={(point) => setMeasure((previous) => [...previous, point])} />}
        <ActiveTool tool={tool} onTool={setTool} onFill={setFill} />
        {on('roads') && roadClasses.length > 0 && <RoadTileLayer classes={roadClasses} onSelect={(id) => select('road', id)} />}
        {on('pois') && visiblePois && (
          <ClusterLayer<PoiProperties> layerId="pois" data={visiblePois} colorBy={POI_COLOR_EXPRESSION} clusterColor="#1d4ed8" individual onSelect={(item) => select('poi', item.id)} />
        )}
        {on('companies') && visibleCompanies && (
          <ClusterLayer<CompanyProperties> layerId="companies" data={visibleCompanies} colorBy={COMPANY_COLOR_EXPRESSION} clusterColor="#0f766e" individual onSelect={(item) => select('company', item.id)} />
        )}
        {parksOn && parks.data && (
          <PointLayer
            layerId="parks"
            data={parks.data}
            color={PARK_COLOR}
            radius={11}
            interactive={tool === null}
            renderPopup={(item) => (
              <div className="flex max-w-60 flex-col gap-1 text-sm">
                <strong className="text-ink-900">{item.name}</strong>
                <span>{HOUSING_STATUS_LABELS[String(item.status)] ?? item.status}{item.area_ha ? ` · ${formatInteger(Number(item.area_ha))} ha` : ''}</span>
              </div>
            )}
          />
        )}
        {housingOn && housing.data && (
          <PointLayer
            layerId="housing"
            data={housing.data}
            color={HOUSING_COLOR}
            radius={10}
            interactive={tool === null}
            renderPopup={(item) => (
              <div className="flex max-w-60 flex-col gap-1 text-sm">
                <strong className="text-ink-900">{item.name}</strong>
                <span>{formatInteger(Number(item.units))} căn · {HOUSING_STATUS_LABELS[String(item.status)] ?? item.status}</span>
              </div>
            )}
          />
        )}
      </ProvinceMap>

      <section
        aria-label="Lớp bản đồ"
        className="absolute left-3 right-3 top-3 z-[1000] max-h-[calc(100%-12rem)] overflow-y-auto rounded-xl bg-white/95 shadow-lg backdrop-blur md:right-auto md:max-h-[calc(100%-11rem)] md:w-72"
      >
        <button
          type="button"
          onClick={() => setPanelOpen((open) => !open)}
          aria-expanded={panelOpen}
          className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-semibold text-ink-900"
        >
          Lớp dữ liệu
          <span aria-hidden="true" className="text-ink-400">
            {panelOpen ? '▴' : '▾'}
          </span>
        </button>
        {panelOpen && (
          <div className="flex flex-col gap-4 border-t border-ink-100 px-4 pb-4 pt-3 text-sm text-ink-800">
            {layerError && <p className="text-xs text-red-600">Không tải được một số lớp: {layerError}</p>}
            {shownPoints > 0 && <p className="text-xs text-ink-600">Đang hiện {formatInteger(shownPoints)} điểm</p>}
            {on('pois') && (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-xs font-medium text-ink-600">Nhóm điểm quan tâm</legend>
                <div className="mb-1 flex gap-3 text-xs">
                  <button type="button" onClick={() => setAll('groups', POI_GROUPS)} className="font-medium text-brand-600 hover:underline">Chọn tất cả</button>
                  <button type="button" onClick={() => setAll('groups', [])} className="font-medium text-brand-600 hover:underline">Bỏ chọn</button>
                </div>
                {POI_GROUPS.map((item) => (
                  <label key={item} className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={groups.includes(item)} onChange={() => toggleIn('groups', groups, POI_GROUPS, item, false)} className="accent-brand-600" />
                    <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full" style={{ backgroundColor: POI_GROUP_COLORS[item] }} />
                    <span className="flex-1">{POI_GROUP_LABELS[item]}</span>
                    <span className="text-xs text-ink-500">{formatInteger(counts.groups[item] ?? 0)}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {on('companies') && (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-xs font-medium text-ink-600">Ngành doanh nghiệp</legend>
                <div className="mb-1 flex gap-3 text-xs">
                  <button type="button" onClick={() => setAll('industries', INDUSTRIES)} className="font-medium text-brand-600 hover:underline">Chọn tất cả</button>
                  <button type="button" onClick={() => setAll('industries', [])} className="font-medium text-brand-600 hover:underline">Bỏ chọn</button>
                </div>
                {INDUSTRIES.map((item) => (
                  <label key={item} className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={industries.includes(item)} onChange={() => toggleIn('industries', industries, INDUSTRIES, item, false)} className="accent-brand-600" />
                    <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full" style={{ backgroundColor: INDUSTRY_COLORS[item] }} />
                    <span className="flex-1">{INDUSTRY_LABELS[item]}</span>
                    <span className="text-xs text-ink-500">{formatInteger(counts.industries[item] ?? 0)}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <div className="flex flex-col gap-1.5">
              {LAYERS.map((item) => (
                <label key={item.key} className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={on(item.key)} onChange={() => toggleIn('layers', layers, LAYERS.map((entry) => entry.key), item.key)} className="accent-brand-600" />
                  {item.label}
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={parksOn} onChange={() => update((next) => (parksOn ? next.delete('parks') : next.set('parks', '1')))} className="accent-brand-600" />
                Khu công nghiệp
              </label>
            </div>
            {on('population') && !fill && (
              <div role="radiogroup" aria-label="Tô màu xã, phường" className="flex flex-col gap-1">
                <p className="text-xs font-medium text-ink-600">Tô màu theo</p>
                {MODES.map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="map-mode"
                      checked={mode === item.key}
                      onChange={() => update((next) => (item.key === 'density' ? next.delete('mode') : next.set('mode', item.key)))}
                      className="accent-brand-600"
                    />
                    {item.label}
                  </label>
                ))}
                {mode === 'market' && (
                  <div className="my-1 flex flex-col gap-1.5 rounded-lg bg-ink-50 p-2">
                    <TargetGroupSelect value={targetGroup} onChange={(value) => update((next) => next.set('group', value))} />
                    {market.loading && <p className="text-xs text-ink-500">Đang tính...</p>}
                    <button type="button" onClick={() => setTool('gap')} className="text-left text-xs font-medium text-brand-600 hover:underline">
                      Đổi trọng số, xem xếp hạng
                    </button>
                  </div>
                )}
                <label className="mt-1 flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={extruded} onChange={() => setExtruded((value) => !value)} className="accent-brand-600" />
                  Cột 3D
                </label>
              </div>
            )}
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-xs font-medium text-ink-600">Mở rộng: nhà ở công nhân</legend>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={housingOn}
                  onChange={() => update((next) => (housingOn ? next.delete('ext') : next.set('ext', 'housing')))}
                  className="accent-brand-600"
                />
                <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full" style={{ backgroundColor: HOUSING_COLOR }} />
                Dự án nhà ở xã hội
              </label>
            </fieldset>
            {on('roads') && (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-xs font-medium text-ink-600">Cấp đường</legend>
                {ROAD_CLASSES.map((item) => (
                  <label key={item} className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={roadClasses.includes(item)} onChange={() => toggleIn('classes', roadClasses, ROAD_CLASSES, item)} className="accent-brand-600" />
                    <span aria-hidden="true" className="inline-block h-1 w-4 rounded" style={{ backgroundColor: ROAD_CLASS_COLORS[item] }} />
                    {ROAD_CLASS_LABELS[item]}
                  </label>
                ))}
              </fieldset>
            )}
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={multi} onChange={() => setMulti((value) => !value)} className="accent-brand-600" />
              Chọn nhiều xã, phường để so sánh
            </label>
            {on('population') && !fill && <ChoroplethLegend title={modeInfo.legend} breaks={breaks} hasNoData={hasNoData} ramp="teal" format={mode === 'market' ? (value) => formatDecimal(Math.round(value * 10) / 10) : formatInteger} />}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={resetFilters} className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-50">
                Đặt lại bộ lọc
              </button>
              <button type="button" onClick={exportCsv} className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-50">
                Xuất CSV
              </button>
            </div>
          </div>
        )}
      </section>

      <MapToolbar tool={tool} onTool={setTool} />

      {tool === 'measure' && (
        <section aria-label="Đo khoảng cách" className="absolute bottom-10 left-1/2 z-[1000] flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-sm shadow-lg">
          <span role="status" className="font-medium text-ink-900">
            {measure.length < 2 ? 'Bấm lên bản đồ để đặt các điểm đo' : `${formatDistance(measured * 1000)} đường thẳng, ${measure.length} điểm`}
          </span>
          <button type="button" disabled={measure.length === 0} onClick={() => setMeasure(measure.slice(0, -1))} className="rounded-md border border-ink-200 px-2 py-1 text-xs text-ink-700 hover:bg-ink-50 disabled:opacity-50">
            Bỏ điểm cuối
          </button>
          <button type="button" disabled={measure.length === 0} onClick={() => setMeasure([])} className="rounded-md border border-ink-200 px-2 py-1 text-xs text-ink-700 hover:bg-ink-50 disabled:opacity-50">
            Đặt lại
          </button>
          <button type="button" onClick={() => setTool(null)} className="rounded-md border border-ink-200 px-2 py-1 text-xs text-ink-700 hover:bg-ink-50">
            Đóng
          </button>
        </section>
      )}

      {picked.length > 0 && (
        <section aria-label="Xã, phường đã chọn" className="absolute bottom-3 left-3 z-[1000] flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs shadow-lg md:left-[calc(18rem+1.5rem)] md:max-w-[40%]">
          <span className="font-medium text-ink-700">Đã chọn {picked.length}/4</span>
          <button type="button" onClick={() => setPicked([])} className="rounded-md border border-ink-200 px-2 py-1 text-ink-700 hover:bg-ink-50">
            Bỏ chọn
          </button>
          <button
            type="button"
            disabled={picked.length < 2}
            onClick={() => navigate(`/compare?communes=${picked.join(',')}`)}
            className="rounded-md bg-brand-600 px-2.5 py-1 font-medium text-white disabled:opacity-50"
          >
            So sánh
          </button>
        </section>
      )}

      {selection && (tool === null || tool === 'measure') && <MapDetails selection={selection} onClose={() => select(null)} onPlace={setPlace} picked={picked} onPick={togglePicked} onTool={setTool} />}
    </div>
  )
}
