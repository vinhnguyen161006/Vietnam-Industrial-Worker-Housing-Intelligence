import type { PathOptions } from 'leaflet'
import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import StatusPanel from '../components/common/StatusPanel'
import BoundaryLayer from '../components/map/BoundaryLayer'
import ChoroplethLegend from '../components/map/ChoroplethLegend'
import CommuneLayer from '../components/map/CommuneLayer'
import { CHOROPLETH_CLASSES, CHOROPLETH_COLORS, NO_DATA_COLOR, SELECTED_STROKE } from '../components/map/choropleth'
import MapSidePanel from '../components/map/MapSidePanel'
import ProvinceMap from '../components/map/ProvinceMap'
import ProvincePopup from '../components/map/ProvincePopup'
import { useAsync } from '../hooks/useAsync'
import { fetchDataSources } from '../services/dataSourceService'
import { fetchCommuneGeoJson } from '../services/communeService'
import { fetchProvinceGeoJson } from '../services/provinceService'
import type { CommuneFeatureCollection, CommuneFeatureProperties } from '../types/commune'
import type { ProvinceFeatureProperties } from '../types/province'
import { classIndex, quantileBreaks } from '../utils/classify'

const BOUNDARY_STYLE: PathOptions = { color: '#1d3a63', weight: 1, fillColor: '#8fd3c9', fillOpacity: 0.25 }

export default function MapPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedCode = searchParams.get('province')
  const selectedCommune = searchParams.get('commune')
  const layer = searchParams.get('layer') === 'density' ? 'density' : 'boundaries'
  const boundaries = useAsync(fetchProvinceGeoJson, [])
  const sources = useAsync(fetchDataSources, [])
  const communities = useAsync<CommuneFeatureCollection | null>(
    () => (selectedCode ? fetchCommuneGeoJson(selectedCode) : Promise.resolve(null)),
    [selectedCode],
  )

  const [closedCode, setClosedCode] = useState<string | null>(null)

  const selectProvince = useCallback(
    (code: string) => {
      setClosedCode(null)
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        next.set('province', code)
        next.delete('commune')
        return next
      })
    },
    [setSearchParams],
  )

  const clearProvince = useCallback(() => {
    setClosedCode(null)
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      next.delete('province')
      next.delete('commune')
      return next
    })
  }, [setSearchParams])

  const selectCommune = useCallback(
    (code: string) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        next.set('commune', code)
        return next
      })
    },
    [setSearchParams],
  )

  const clearCommune = useCallback(() => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous)
      next.delete('commune')
      return next
    })
  }, [setSearchParams])

  const setLayer = useCallback(
    (value: 'boundaries' | 'density') => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        if (value === 'density') next.set('layer', 'density')
        else next.delete('layer')
        return next
      })
    },
    [setSearchParams],
  )

  const collection = boundaries.data
  const densities = useMemo(
    () =>
      (collection?.features ?? [])
        .map((feature) => feature.properties.population_density)
        .filter((value): value is number => value !== null),
    [collection],
  )
  const breaks = useMemo(() => quantileBreaks(densities, CHOROPLETH_CLASSES), [densities])
  const hasNoData = (collection?.features ?? []).some((feature) => feature.properties.population_density === null)
  const properties = useMemo(
    () => (collection?.features ?? []).map((feature) => feature.properties),
    [collection],
  )

  const styleFor = useCallback(
    (item: ProvinceFeatureProperties, selected: boolean): PathOptions => {
      const base: PathOptions = layer === 'density' ? densityStyle(item.population_density, breaks) : BOUNDARY_STYLE
      return selected ? { ...base, color: SELECTED_STROKE, weight: 3 } : base
    },
    [layer, breaks],
  )

  const communeCollection = communities.data
  const communeDensities = useMemo(
    () =>
      (communeCollection?.features ?? [])
        .map((feature) => feature.properties.population_density)
        .filter((value): value is number => value !== null),
    [communeCollection],
  )
  const communeBreaks = useMemo(
    () => quantileBreaks(communeDensities, CHOROPLETH_CLASSES),
    [communeDensities],
  )
  const communeHasNoData = (communeCollection?.features ?? []).some(
    (feature) => feature.properties.population_density === null,
  )
  const legendBreaks = communeBreaks.length > 0 ? communeBreaks : breaks

  const communeStyleFor = useCallback(
    (item: CommuneFeatureProperties, selected: boolean): PathOptions => {
      const base: PathOptions =
        layer === 'density'
          ? densityStyle(item.population_density, communeBreaks)
          : { color: '#1d3a63', weight: 0.6, fillColor: '#8fd3c9', fillOpacity: 0.05 }
      return selected ? { ...base, color: SELECTED_STROKE, weight: 2.5 } : base
    },
    [layer, communeBreaks],
  )

  if (boundaries.loading) {
    return <StatusPanel>Loading province boundaries...</StatusPanel>
  }

  if (boundaries.error) {
    return (
      <StatusPanel tone="error" action={{ label: 'Retry', onClick: boundaries.reload }}>
        Could not load province boundaries: {boundaries.error}
      </StatusPanel>
    )
  }

  if (!collection || collection.features.length === 0) {
    return <StatusPanel>No boundary data. Run the data import.</StatusPanel>
  }

  const selected = collection.features.find((feature) => feature.properties.province_code === selectedCode)
  const sourceNames = (sources.data ?? []).map((source) => source.source_name)

  return (
    <section className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Map layer">
            <LayerButton active={layer === 'boundaries'} onClick={() => setLayer('boundaries')}>
              Boundaries
            </LayerButton>
            <LayerButton active={layer === 'density'} onClick={() => setLayer('density')}>
              Population density
            </LayerButton>
          </div>
          <div className="relative h-[60vh] min-h-[420px] overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card lg:h-[calc(100vh-15rem)]">
            <ProvinceMap>
              <BoundaryLayer
                data={collection}
                getId={(item) => item.province_code}
                selectedId={selectedCode}
                onSelect={selectProvince}
                styleFor={styleFor}
              />
              {communeCollection && (
                <CommuneLayer
                  data={communeCollection}
                  selectedCode={selectedCommune}
                  onSelect={selectCommune}
                  styleFor={communeStyleFor}
                  forceVisible={selectedCommune !== null}
                />
              )}
              {selected && closedCode !== selected.properties.province_code && (
                <ProvincePopup
                  key={selected.properties.province_code}
                  provinceCode={selected.properties.province_code}
                  position={[selected.properties.label_point.lat, selected.properties.label_point.lng]}
                  onClose={() => setClosedCode(selected.properties.province_code)}
                />
              )}
            </ProvinceMap>
            {layer === 'density' && (
              <ChoroplethLegend
                breaks={legendBreaks}
                hasNoData={communeCollection ? communeHasNoData : hasNoData}
              />
            )}
          </div>
          <p className="text-xs text-ink-500">
            CRS: EPSG:4326 (WGS84). Boundaries: MIT (thanglequoc/vietnamese-provinces-database). Base map: © OpenStreetMap
            contributors (ODbL). {collection.features.length} provinces. Communes: MIT (same dataset). Commune population: WorldPop R2025A, CC BY 4.0, level C estimate for Bắc Ninh, Hải Phòng and Đồng Nai.
            {sourceNames.length > 0 && ` Sources: ${sourceNames.join('; ')}.`}
          </p>
        </div>
        <MapSidePanel
          properties={properties}
          layer={layer}
          breaks={breaks}
          selectedCode={selected ? selected.properties.province_code : null}
          selectedCommune={selectedCommune}
          onSelect={selectProvince}
          onClear={clearProvince}
          onSelectCommune={selectCommune}
          onClearCommune={clearCommune}
        />
      </div>
    </section>
  )
}

function densityStyle(value: number | null, breaks: number[]): PathOptions {
  if (value === null) {
    return { color: '#ffffff', weight: 1, fillColor: NO_DATA_COLOR, fillOpacity: 0.9 }
  }
  return {
    color: '#ffffff',
    weight: 1,
    fillColor: CHOROPLETH_COLORS[classIndex(value, breaks)],
    fillOpacity: 0.85,
  }
}

function LayerButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
        active ? 'bg-accent-600 text-white' : 'border border-ink-300 bg-white text-ink-700 hover:bg-ink-50'
      }`}
    >
      {children}
    </button>
  )
}
