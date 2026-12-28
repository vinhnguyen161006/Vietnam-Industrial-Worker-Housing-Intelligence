import { useMemo } from 'react'

import { useAsync } from '../../hooks/useAsync'
import { runBuffer, runIsochrone } from '../../services/platformService'
import type { BufferResponse, IsochroneBand } from '../../types/platform'
import { formatDecimal, formatInteger } from '../../utils/format'
import { INDUSTRY_COLORS, INDUSTRY_LABELS, POI_GROUP_COLORS, POI_GROUP_LABELS } from '../../utils/labels'
import { formatSite, SITE_COLORS, SITE_RADII, TRAVEL_MINUTES, TRAVEL_MODES, TRAVEL_PARAM, useSites } from '../../utils/sites'
import { ColumnChart } from '../charts/AnalyticsCharts'
import BarList from '../charts/BarList'
import ChartFrame from '../charts/ChartFrame'
import { Gauge } from '../charts/MoreCharts'
import GlobalSearch from '../common/GlobalSearch'
import { Segmented } from '../common/ViewSwitcher'
import AreaLayer from '../map/AreaLayer'
import BufferLayer from '../map/BufferLayer'
import FitBounds from '../map/FitBounds'
import MapClickPicker from '../map/MapClickPicker'
import { CountList, Row } from '../map/MapDetails'
import SiteMarker from '../map/SiteMarker'
import ToolShell, { mapPadding, type MapToolProps } from '../map/ToolShell'
import DataTable, { type Column } from '../tables/DataTable'
import { REACH_OPTIONS, siteError, type SiteArea } from './area'
import { Button, ParkSelect, SiteLinks } from './controls'

const BAND_COLORS: Record<number, string> = { 5: '#134e4a', 10: '#0d9488', 15: '#5eead4' }

function distanceBins(result: BufferResponse) {
  const step = result.radius_km <= 1 ? 0.25 : result.radius_km <= 5 ? 1 : 2
  const count = Math.ceil(result.radius_km / step)
  return Array.from({ length: count }, (_, index) => {
    const from = index * step
    const to = from + step
    const inBin = (point: { distance_m: number }) => point.distance_m / 1000 >= from && (point.distance_m / 1000 < to || (index === count - 1 && point.distance_m / 1000 <= to))
    return { label: `${formatDecimal(from)}–${formatDecimal(to)}`, pois: result.pois.filter(inBin).length, companies: result.companies.filter(inBin).length }
  })
}

function GroupBars({ title, counts, labels, colors }: { title: string; counts: Record<string, number>; labels: Record<string, string>; colors: Record<string, string> }) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])
  return (
    <ChartFrame title={title} columns={['Nhóm', 'Số lượng']} rows={entries.map(([code, count]) => [labels[code] ?? code, formatInteger(count)])}>
      {entries.length === 0 ? <p className="text-ink-500">Không có điểm nào trong vùng.</p> : <BarList ariaLabel={title} data={entries.map(([code, count]) => ({ label: labels[code] ?? code, value: count, color: colors[code] }))} />}
    </ChartFrame>
  )
}

const communeColumns: Column<BufferResponse['communes'][number]>[] = [
  { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
  { key: 'share', header: 'Tỷ lệ diện tích trong vùng đệm', value: (row) => row.area_share, align: 'right', render: (row) => `${formatDecimal(row.area_share * 100)}%` },
  { key: 'pop', header: 'Dân số trong vùng (≈)', value: (row) => row.estimated_population, align: 'right', render: (row) => formatInteger(row.estimated_population) },
]

function BufferDrawer({ result }: { result: BufferResponse }) {
  const bins = distanceBins(result)
  const widest = [...result.communes].sort((a, b) => b.area_share - a.area_share)[0]
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <GroupBars title="Theo nhóm điểm quan tâm" counts={result.poi_groups} labels={POI_GROUP_LABELS} colors={POI_GROUP_COLORS} />
        <GroupBars title="Theo ngành doanh nghiệp" counts={result.company_industries} labels={INDUSTRY_LABELS} colors={INDUSTRY_COLORS} />
        <ChartFrame title="Số điểm theo khoảng cách" columns={['Khoảng (km)', 'Điểm quan tâm', 'Doanh nghiệp']} rows={bins.map((bin) => [bin.label, bin.pois, bin.companies])}>
          <ColumnChart ariaLabel="Số điểm theo khoảng cách tới tâm" labels={bins.map((bin) => bin.label)} values={bins.map((bin) => bin.pois + bin.companies)} color="#2563eb" yName="Số điểm" xName="Khoảng cách (km)" />
        </ChartFrame>
        <ChartFrame title="Phủ lên xã, phường" columns={['Xã, phường', 'Tỷ lệ (%)']} rows={result.communes.map((row) => [row.commune_name, formatDecimal(row.area_share * 100)])}>
          {widest ? <Gauge ariaLabel={`Vùng đệm phủ ${formatDecimal(widest.area_share * 100)}% diện tích ${widest.commune_name}`} value={widest.area_share * 100} label={`Phủ nhiều nhất: ${widest.commune_name}`} /> : <p className="text-ink-500">Không có xã, phường nào.</p>}
        </ChartFrame>
      </div>
      <DataTable title="Xã, phường trong vùng đệm" columns={communeColumns} rows={result.communes} rowKey={(row) => row.commune_code} fileName="vung-dem-xa-phuong.csv" searchable={false} />
    </>
  )
}

function BandsDrawer({ bands, mode }: { bands: IsochroneBand[]; mode: string }) {
  const groups = Object.keys(POI_GROUP_LABELS).filter((code) => bands.some((band) => band.poi_groups[code]))
  const columns: Column<IsochroneBand>[] = [
    { key: 'minutes', header: 'Thời gian', value: (row) => `${row.minutes} phút` },
    { key: 'area', header: 'Diện tích (≈ km²)', value: (row) => row.area_km2, align: 'right', render: (row) => formatDecimal(row.area_km2) },
    { key: 'population', header: 'Dân số (≈)', value: (row) => row.estimated_population, align: 'right', render: (row) => (row.estimated_population === null ? '—' : `≈${formatInteger(row.estimated_population)}`) },
    { key: 'pois', header: 'Điểm quan tâm', value: (row) => row.poi_total, align: 'right', render: (row) => formatInteger(row.poi_total) },
    { key: 'companies', header: 'Doanh nghiệp', value: (row) => row.company_total, align: 'right', render: (row) => formatInteger(row.company_total) },
    ...groups.map((code): Column<IsochroneBand> => ({ key: code, header: POI_GROUP_LABELS[code], value: (row) => row.poi_groups[code] ?? 0, align: 'right', render: (row) => formatInteger(row.poi_groups[code] ?? 0) })),
  ]
  return <DataTable title={`Trong tầm ${mode === 'walk' ? 'đi bộ' : 'đi xe máy'}`} columns={columns} rows={bands} rowKey={(row) => String(row.minutes)} fileName="vung-di-duoc.csv" searchable={false} />
}

export default function ReachTool({ onTool }: MapToolProps) {
  const { sites, radius, mode, minutes, byTime, setSite, setRadius, setParam, params } = useSites(TRAVEL_PARAM)
  const padding = useMemo(mapPadding, [])
  const { point, raw } = sites.a
  const buffer = useAsync(() => (point && !byTime ? runBuffer({ point }, radius) : Promise.resolve(null)), [raw, byTime, radius], true)
  const zones = useAsync(() => (point && byTime ? runIsochrone({ point }, mode) : Promise.resolve(null)), [raw, byTime, mode], true)
  const state = byTime ? zones : buffer
  const error = siteError(sites.a, state)
  const circle = byTime ? null : buffer.data
  const bands = byTime ? zones.data?.bands : undefined
  const data: SiteArea | null = circle ?? bands?.find((band) => band.minutes === minutes) ?? null
  const shapes = useMemo(() => (circle ? [circle.polygon] : bands ? [bands[bands.length - 1].polygon] : []), [circle, bands])
  const drawer = circle ? <BufferDrawer result={circle} /> : bands && <BandsDrawer bands={bands} mode={mode} />

  return (
    <>
      <MapClickPicker enabled onPick={(picked) => setSite('a', picked)} />
      {circle && <AreaLayer id="reach" polygon={circle.polygon} color={SITE_COLORS.a} />}
      {circle && <BufferLayer pois={circle.pois} companies={circle.companies} />}
      {[...(bands ?? [])].reverse().map((band) => (
        <AreaLayer key={band.minutes} id={`isochrone-${band.minutes}`} polygon={band.polygon} color={BAND_COLORS[band.minutes]} opacity={band.minutes === minutes ? 0.4 : 0.2} />
      ))}
      {point && <SiteMarker point={point} label="A" color={SITE_COLORS.a} />}
      <FitBounds shapes={shapes} padding={padding} />
      <ToolShell title="Quanh điểm này" onClose={() => onTool(null)} onReset={() => setSite('a', null)} drawer={drawer}>
        <p className="text-xs text-ink-600">{point ? `Tâm: ${formatSite(point)}${data?.near_road ? `, gần ${data.near_road}` : ''}. Bấm chỗ khác để đổi.` : 'Bấm lên bản đồ hoặc tìm theo tên.'}</p>
        <GlobalSearch label="Tìm điểm trung tâm" placeholder="Tên xã, điểm, doanh nghiệp, đường" onChoose={(item) => item.point && setSite('a', item.point)} />
        <ParkSelect onChoose={(place) => setSite('a', place)} />
        <Segmented options={REACH_OPTIONS} value={byTime ? 'time' : 'radius'} onChange={(value) => setParam('by', value === 'time' ? 'time' : null)} label="Cách tính phạm vi" />
        {byTime && <Segmented options={TRAVEL_MODES} value={mode} onChange={(value) => setParam(TRAVEL_PARAM, value)} label="Phương tiện" />}
        <div className="flex flex-wrap gap-2">
          {byTime
            ? TRAVEL_MINUTES.map((value) => (
                <Button key={value} active={minutes === value} onClick={() => setParam('t', String(value))}>
                  <span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: BAND_COLORS[value] }} />
                  {value} phút
                </Button>
              ))
            : SITE_RADII.map((value) => (
                <Button key={value} active={radius === value} onClick={() => setRadius(value)}>
                  {value} km
                </Button>
              ))}
        </div>
        {state.loading && point && <p className="text-ink-500">Đang tính...</p>}
        {error && (
          <p role="alert" className="text-red-600">
            {error}
          </p>
        )}
        {data && (
          <section aria-label="Kết quả quanh điểm">
            <dl>
              <Row label="Dân số">{data.estimated_population === null ? '—' : `≈${formatInteger(data.estimated_population)}`}</Row>
              <Row label="Doanh nghiệp">{formatInteger(data.company_total)}</Row>
              <Row label="Điểm quan tâm">{formatInteger(data.poi_total)}</Row>
              {circle && <Row label="Xã, phường giao cắt">{formatInteger(circle.communes.length)}</Row>}
            </dl>
            {data.poi_total > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-brand-600">Theo nhóm điểm</summary>
                <CountList counts={data.poi_groups} labels={POI_GROUP_LABELS} />
              </details>
            )}
          </section>
        )}
        {data && <SiteLinks params={params} onTool={onTool} />}
      </ToolShell>
    </>
  )
}
