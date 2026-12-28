import type { LineString, Polygon } from 'geojson'
import { useMemo, useState } from 'react'

import { useAsync } from '../../hooks/useAsync'
import { runRoute } from '../../services/platformService'
import type { LatLng } from '../../types/market'
import { ROAD_CLASS_LABELS } from '../../utils/labels'
import { formatDistance, formatMinutes, formatSite, SITE_COLORS, SITE_KEYS, SITE_LABELS, siteErrorText, TRAVEL_MODES, TRAVEL_PARAM, useSites, type SiteKey } from '../../utils/sites'
import GlobalSearch from '../common/GlobalSearch'
import { Segmented } from '../common/ViewSwitcher'
import FitBounds from '../map/FitBounds'
import LineLayer from '../map/LineLayer'
import MapClickPicker from '../map/MapClickPicker'
import SiteMarker from '../map/SiteMarker'
import ToolShell, { mapPadding, type MapToolProps } from '../map/ToolShell'
import { Button, ClearSite, SiteLinks } from './controls'

const COLOR = '#1b4a33'

function between(from: LatLng, to: LatLng): LineString {
  return { type: 'LineString', coordinates: [[from.lng, from.lat], [to.lng, to.lat]] }
}

export default function RouteTool({ onTool }: MapToolProps) {
  const { sites, mode, setSite, clearSites, swapSites, setParam, params } = useSites(TRAVEL_PARAM)
  const [active, setActive] = useState<SiteKey>(sites.a.point ? 'b' : 'a')
  const padding = useMemo(mapPadding, [])
  const start = sites.a.point
  const end = sites.b.point
  const ready = start !== null && end !== null
  const route = useAsync(() => (start && end ? runRoute(start, end, mode) : Promise.resolve(null)), [sites.a.raw, sites.b.raw, mode], true)
  const result = ready && !route.error ? route.data : null
  const shapes = useMemo<Polygon[]>(() => (result ? [{ type: 'Polygon', coordinates: [result.line.coordinates] }] : []), [result])
  const access = useMemo(() => (result && start && end ? { a: between(start, result.start), b: between(result.end, end) } : null), [result])

  function place(key: SiteKey, point: LatLng) {
    setSite(key, point)
    const other = key === 'a' ? 'b' : 'a'
    if (!sites[other].point) setActive(other)
  }

  return (
    <>
      <MapClickPicker enabled onPick={(point) => place(active, point)} />
      {access && SITE_KEYS.map((key) => <LineLayer key={key} id={`access-${key}`} line={access[key]} color={COLOR} dashed />)}
      {result && <LineLayer id="route" line={result.line} color={COLOR} />}
      {SITE_KEYS.map((key) => {
        const point = sites[key].point
        return point && <SiteMarker key={key} point={point} label={key.toUpperCase()} color={SITE_COLORS[key]} />
      })}
      <FitBounds shapes={shapes} padding={padding} />
      <ToolShell
        title="Chỉ đường"
        onClose={() => onTool(null)}
        onReset={() => {
          clearSites()
          setActive('a')
        }}
      >
        <p className="text-xs text-ink-600">Tìm theo tên, hoặc chọn vị trí cần đặt rồi bấm lên bản đồ.</p>
        {SITE_KEYS.map((key) => (
          <section key={key} aria-label={SITE_LABELS[key]} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: SITE_COLORS[key] }} />
              <Button active={active === key} onClick={() => setActive(key)}>
                {key === 'a' ? 'Điểm đi A' : 'Điểm đến B'}
              </Button>
              {sites[key].point && <span className="text-xs tabular-nums text-ink-700">{formatSite(sites[key].point)}</span>}
              <ClearSite
                site={sites[key]}
                name={SITE_LABELS[key]}
                onClear={() => {
                  setSite(key, null)
                  setActive(key)
                }}
              />
            </div>
            <GlobalSearch label={`Tìm vị trí ${key.toUpperCase()}`} placeholder="Tên xã, điểm, doanh nghiệp, đường" onChoose={(item) => item.point && place(key, item.point)} />
            {sites[key].invalid && (
              <p role="alert" className="text-xs text-red-600">
                Tọa độ trong đường dẫn không hợp lệ. Hãy chọn lại.
              </p>
            )}
          </section>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={TRAVEL_MODES} value={mode} onChange={(value) => setParam(TRAVEL_PARAM, value)} label="Phương tiện" />
          <button type="button" disabled={!ready} onClick={swapSites} className="rounded-md border border-ink-200 px-3 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50 disabled:opacity-50">
            Đổi chiều
          </button>
        </div>
        {ready && route.loading && <p className="text-ink-500">Đang tìm đường...</p>}
        {ready && route.error && (
          <p role="alert" className="text-red-600">
            {siteErrorText(route.error, route.errorStatus)}
          </p>
        )}
        {result && (
          <section aria-label="Kết quả đường đi" className="flex flex-col gap-3">
            <p className="text-base font-semibold text-ink-900">
              {formatDistance(result.distance_m)}, ≈{formatMinutes(result.minutes)}
            </p>
            <p className="text-xs text-ink-600">
              Đường thẳng {formatDistance(result.straight_m)}.{result.access_m > 50 && ` Đi bộ ra đường ≈${formatDistance(result.access_m)} (nét chấm).`}
            </p>
            <ol className="list-decimal space-y-1 pl-8 text-ink-800">
              {result.steps.map((step, index) => (
                <li key={index}>
                  <span className="flex justify-between gap-2">
                    <span className="min-w-0 break-words">{step.name ?? `Đường chưa có tên (${ROAD_CLASS_LABELS[step.road_class].toLowerCase()})`}</span>
                    <span className="shrink-0 tabular-nums text-ink-600">{formatDistance(step.distance_m)}</span>
                  </span>
                </li>
              ))}
            </ol>
            <SiteLinks params={params} onTool={onTool} />
          </section>
        )}
      </ToolShell>
    </>
  )
}
