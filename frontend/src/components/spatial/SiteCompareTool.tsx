import { useMemo, useState } from 'react'

import { useAsync } from '../../hooks/useAsync'
import { fetchParks } from '../../services/parkService'
import type { LatLng } from '../../types/market'
import type { ParkItem } from '../../types/park'
import { FOCUS_PROVINCE } from '../../utils/focus'
import { formatDecimal, formatInteger } from '../../utils/format'
import { INDUSTRY_LABELS, POI_GROUP_LABELS } from '../../utils/labels'
import { distanceKm, formatSite, SITE_COLORS, SITE_KEYS, SITE_LABELS, reportLink, SITE_RADII, sitesOnly, TRAVEL_MINUTES, TRAVEL_MODES, TRAVEL_PARAM, useSites, type SiteKey, type SiteParam } from '../../utils/sites'
import AreaLayer from '../map/AreaLayer'
import FitBounds from '../map/FitBounds'
import MapClickPicker from '../map/MapClickPicker'
import { Row } from '../map/MapDetails'
import SiteMarker from '../map/SiteMarker'
import ToolShell, { mapPadding, type MapToolProps } from '../map/ToolShell'
import DataTable, { type Column } from '../tables/DataTable'
import GlobalSearch from '../common/GlobalSearch'
import { Segmented } from '../common/ViewSwitcher'
import { loadArea, REACH_OPTIONS, siteError } from './area'
import { Button, ClearSite, ParkSelect, ReportLink } from './controls'

interface CompareRow {
  key: string
  label: string
  a: number | null
  b: number | null
  approximate?: boolean
}

export function nearestPark(point: LatLng, parks: ParkItem[]): { park: ParkItem; km: number } | null {
  return parks
    .map((park) => ({ park, km: distanceKm(point, { lat: park.latitude, lng: park.longitude }) }))
    .reduce<{ park: ParkItem; km: number } | null>((best, item) => (best === null || item.km < best.km ? item : best), null)
}

function countRows(prefix: string, labels: Record<string, string>, a?: Record<string, number>, b?: Record<string, number>): CompareRow[] {
  const codes = Object.keys(labels).filter((code) => a?.[code] || b?.[code])
  return codes.map((code) => ({ key: `${prefix}-${code}`, label: labels[code], a: a ? (a[code] ?? 0) : null, b: b ? (b[code] ?? 0) : null }))
}

function show(value: number | null, approximate?: boolean) {
  return value === null ? '—' : `${approximate ? '≈' : ''}${formatDecimal(value)}`
}

export default function SiteCompareTool({ onTool }: MapToolProps) {
  const { sites, radius, mode, minutes, byTime, setSite, clearSites, setRadius, setParam, params } = useSites(TRAVEL_PARAM)
  const padding = useMemo(mapPadding, [])
  const [active, setActive] = useState<SiteKey>(sites.a.point ? 'b' : 'a')
  const parks = useAsync(() => fetchParks(FOCUS_PROVINCE), [])
  const load = (site: SiteParam) => loadArea(site, byTime ? { mode, minutes } : { radius })
  const reach = byTime ? `${mode}-${minutes}` : `${radius}`
  const areas = {
    a: useAsync(() => load(sites.a), [sites.a.raw, reach], true),
    b: useAsync(() => load(sites.b), [sites.b.raw, reach], true),
  }
  const { data: areaA } = areas.a
  const { data: areaB } = areas.b
  const shapes = useMemo(() => [areaA, areaB].flatMap((area) => (area ? [area.polygon] : [])), [areaA, areaB])
  const parkItems = parks.data?.items ?? []
  const near = { a: sites.a.point && nearestPark(sites.a.point, parkItems), b: sites.b.point && nearestPark(sites.b.point, parkItems) }

  function pick(point: LatLng, key: SiteKey = active) {
    setSite(key, point)
    const other = key === 'a' ? 'b' : 'a'
    if (!sites[other].point) setActive(other)
  }

  const rows: CompareRow[] = [
    { key: 'population', label: 'Dân số trong vùng', a: areaA?.estimated_population ?? null, b: areaB?.estimated_population ?? null, approximate: true },
    { key: 'pois', label: 'Điểm quan tâm', a: areaA?.poi_total ?? null, b: areaB?.poi_total ?? null },
    ...countRows('poi', POI_GROUP_LABELS, areaA?.poi_groups, areaB?.poi_groups).map((row) => ({ ...row, label: `Điểm: ${row.label.toLowerCase()}` })),
    { key: 'companies', label: 'Doanh nghiệp', a: areaA?.company_total ?? null, b: areaB?.company_total ?? null },
    ...countRows('industry', INDUSTRY_LABELS, areaA?.company_industries, areaB?.company_industries).map((row) => ({ ...row, label: `Ngành: ${row.label.toLowerCase()}` })),
    { key: 'park', label: 'Khu công nghiệp gần nhất (km, đường thẳng)', a: near.a ? near.a.km : null, b: near.b ? near.b.km : null, approximate: true },
  ]
  const difference = (row: CompareRow) => (row.a === null || row.b === null ? null : Math.round((row.a - row.b) * 100) / 100)
  const columns: Column<CompareRow>[] = [
    { key: 'label', header: 'Chỉ tiêu', value: (row) => row.label },
    { key: 'a', header: 'Vị trí A', value: (row) => row.a, align: 'right', render: (row) => show(row.a, row.approximate) },
    { key: 'b', header: 'Vị trí B', value: (row) => row.b, align: 'right', render: (row) => show(row.b, row.approximate) },
    {
      key: 'difference',
      header: 'Chênh lệch (A − B)',
      value: difference,
      align: 'right',
      render: (row) => {
        const value = difference(row)
        return value === null ? '—' : `${value > 0 ? '+' : ''}${formatDecimal(value)}`
      },
    },
  ]

  return (
    <>
      <MapClickPicker enabled onPick={(point) => pick(point)} />
      {SITE_KEYS.map((key) => {
        const area = areas[key].data
        const point = sites[key].point
        return [
          area && <AreaLayer key={`area-${key}`} id={`site-${key}`} polygon={area.polygon} color={SITE_COLORS[key]} />,
          point && <SiteMarker key={`marker-${key}`} point={point} label={key.toUpperCase()} color={SITE_COLORS[key]} />,
        ]
      })}
      <FitBounds shapes={shapes} padding={padding} />
      <ToolShell
        title="So sánh 2 vị trí"
        onClose={() => onTool(null)}
        onReset={() => {
          clearSites()
          setActive('a')
        }}
        drawer={(areaA || areaB) && <DataTable title={byTime ? `So sánh trong ${minutes} phút ${mode === 'walk' ? 'đi bộ' : 'đi xe máy'}` : `So sánh trong bán kính ${formatInteger(radius)} km`} columns={columns} rows={rows} rowKey={(row) => row.key} fileName="so-sanh-vi-tri.csv" searchable={false} pageSize={30} />}
      >
        <p className="text-xs text-ink-600">Chọn vị trí cần đặt, rồi bấm lên bản đồ.</p>
        {SITE_KEYS.map((key) => {
          const error = siteError(sites[key], areas[key])
          const nearby = near[key]
          return (
            <section key={key} aria-label={SITE_LABELS[key]} className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: SITE_COLORS[key] }} />
                <Button active={active === key} onClick={() => setActive(key)}>
                  Đặt vị trí {key.toUpperCase()}
                </Button>
                <ClearSite
                  site={sites[key]}
                  name={SITE_LABELS[key]}
                  onClear={() => {
                    setSite(key, null)
                    setActive(key)
                  }}
                />
              </div>
              <GlobalSearch label={`Tìm vị trí ${key.toUpperCase()}`} placeholder="Tìm theo tên" onChoose={(item) => item.point && pick(item.point, key)} />
              <ParkSelect onChoose={(point) => pick(point, key)} />
              {sites[key].point && <p className="text-xs tabular-nums text-ink-700">{formatSite(sites[key].point)}</p>}
              {areas[key].data?.near_road && !error && <p className="text-xs text-ink-600">Gần {areas[key].data.near_road}</p>}
              {nearby && !error && (
                <p className="text-xs text-ink-600">
                  Gần {nearby.park.name}, ≈{formatDecimal(nearby.km)} km
                </p>
              )}
              {areas[key].loading && sites[key].point && <p className="text-xs text-ink-500">Đang tính...</p>}
              {error && (
                <p role="alert" className="text-xs text-red-600">
                  {error}
                </p>
              )}
            </section>
          )
        })}
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink-900">Phạm vi</h2>
          <Segmented options={REACH_OPTIONS} value={byTime ? 'time' : 'radius'} onChange={(value) => setParam('by', value === 'time' ? 'time' : null)} label="Cách tính phạm vi" />
          {byTime ? (
            <>
              <Segmented options={TRAVEL_MODES} value={mode} onChange={(value) => setParam(TRAVEL_PARAM, value)} label="Phương tiện" />
              <div role="group" aria-label="Thời gian" className="flex flex-wrap gap-2">
                {TRAVEL_MINUTES.map((value) => (
                  <Button key={value} active={minutes === value} onClick={() => setParam('t', String(value))}>
                    {value} phút
                  </Button>
                ))}
              </div>
            </>
          ) : (
            <div role="group" aria-label="Bán kính" className="flex flex-wrap gap-2">
              {SITE_RADII.map((value) => (
                <Button key={value} active={radius === value} onClick={() => setRadius(value)}>
                  {value} km
                </Button>
              ))}
            </div>
          )}
        </div>
        {(areaA || areaB) && (
          <section aria-label="Kết quả so sánh">
            <dl>
              {rows.filter((row) => ['population', 'pois', 'companies'].includes(row.key)).map((row) => (
                <Row key={row.key} label={row.label}>
                  {show(row.a, row.approximate)} | {show(row.b, row.approximate)}
                </Row>
              ))}
            </dl>
          </section>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onTool('checklist')}>Khảo sát thực địa</Button>
          <Button onClick={() => onTool('plans')}>Lưu phương án</Button>
          {(areaA || areaB) && <ReportLink to={reportLink(sitesOnly(params))} />}
        </div>
      </ToolShell>
    </>
  )
}
