import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import AreaLayer from '../components/map/AreaLayer'
import CommuneValueMap from '../components/map/CommuneValueMap'
import FitBounds from '../components/map/FitBounds'
import MapIdle from '../components/map/MapIdle'
import SiteMarker from '../components/map/SiteMarker'
import GapExplanation from '../components/spatial/GapExplanation'
import { siteError } from '../components/spatial/area'
import { nearestPark } from '../components/spatial/SiteCompareTool'
import { useAsync } from '../hooks/useAsync'
import { useCommuneOptions } from '../hooks/useCommuneOptions'
import { fetchParks } from '../services/parkService'
import { fetchGapValidation, fetchTargetGroups, runBuffer, runIsochrone, runMarketGap, runRoute } from '../services/platformService'
import type { BufferResponse, IsochroneResponse, MarketGapResponse, RouteResponse } from '../types/platform'
import { FOCUS_PROVINCE } from '../utils/focus'
import { formatDecimal, formatInteger, formatPercent } from '../utils/format'
import { customerInfo, parseWeights, validationSummary, weightsParam } from '../utils/gapText'
import { POI_GROUP_LABELS } from '../utils/labels'
import { CHECKLIST_TOTAL, readChecklist, SITE_CHECKLIST } from '../utils/siteChecklist'
import { formatDistance, formatMinutes, formatSite, SITE_COLORS, SITE_KEYS, SITE_LABELS, siteErrorText, useSites, type SiteKey, type SiteParam } from '../utils/sites'

const MAP_WAIT_MS = 15000
const TOP_ROWS = 10

function Section({ title, long = false, children }: { title: string; long?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className={`flex flex-col gap-2 ${long ? 'report-long' : ''}`}>
      <h2 className="border-b border-ink-200 pb-1 text-base font-semibold text-ink-900">{title}</h2>
      {children}
    </section>
  )
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-ink-600">
          <tr>
            {head.map((cell, index) => (
              <th key={cell} scope="col" className={`py-1 pr-3 font-medium ${index > 0 ? 'text-right' : ''}`}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, index) => (
                <td key={index} className={`py-1 pr-3 ${index > 0 ? 'text-right tabular-nums' : ''}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Failure({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-red-600">
      Không tải được: {message}
    </p>
  )
}

const approximate = (value: number | null | undefined) => (value === null || value === undefined ? '—' : `≈${formatInteger(value)}`)

function useSiteData(site: SiteParam, radius: number, mode: 'walk' | 'motorbike') {
  const buffer = useAsync(() => (site.point ? runBuffer({ point: site.point }, radius) : Promise.resolve(null)), [site.raw, radius], true)
  const zone = useAsync(() => (site.point ? runIsochrone({ point: site.point }, mode) : Promise.resolve(null)), [site.raw, mode], true)
  return { buffer, zone }
}

function radiusRows(keys: SiteKey[], buffers: Record<SiteKey, BufferResponse | null>) {
  const groups = Object.keys(POI_GROUP_LABELS).filter((code) => keys.some((key) => buffers[key]?.poi_groups[code]))
  return [
    ['Dân số', ...keys.map((key) => approximate(buffers[key]?.estimated_population))],
    ['Doanh nghiệp', ...keys.map((key) => formatInteger(buffers[key]?.company_total))],
    ['Điểm quan tâm', ...keys.map((key) => formatInteger(buffers[key]?.poi_total))],
    ...groups.map((code) => [POI_GROUP_LABELS[code], ...keys.map((key) => (buffers[key] ? formatInteger(buffers[key].poi_groups[code] ?? 0) : '—'))]),
  ]
}

function zoneRows(zone: IsochroneResponse) {
  return zone.bands.map((band) => [`${band.minutes} phút`, `≈${formatDecimal(band.area_km2)}`, approximate(band.estimated_population), formatInteger(band.poi_total), formatInteger(band.company_total)])
}

function mainRoads(route: RouteResponse): string {
  const lengths = new Map<string, number>()
  route.steps.forEach((step) => step.name && lengths.set(step.name, (lengths.get(step.name) ?? 0) + step.distance_m))
  const longest = [...lengths].sort((a, b) => b[1] - a[1]).slice(0, 5)
  return longest.length > 0 ? longest.map(([name, metres]) => `${name} (${formatDistance(metres)})`).join(', ') : 'chưa có tên'
}

function CommuneRank({ siteKey, code, name, gap }: { siteKey: SiteKey; code: string | null; name: string; gap: MarketGapResponse }) {
  const row = gap.rows.find((item) => item.commune_code === code)
  if (row) {
    return (
      <div className="flex flex-col gap-1">
        <p className="break-after-avoid text-sm font-medium text-ink-900">
          {SITE_LABELS[siteKey]} thuộc {row.commune_name}
        </p>
        <GapExplanation row={row} weights={gap.weights} total={gap.rows.length} customer={gap.customer} />
      </div>
    )
  }
  return (
    <p className="text-sm text-ink-700">
      {SITE_LABELS[siteKey]} thuộc {name}: chưa đủ dữ liệu để xếp hạng.
    </p>
  )
}

function ChecklistSummary({ siteKey, raw }: { siteKey: SiteKey; raw: string }) {
  const state = readChecklist(raw)
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="font-medium text-ink-900">
        {SITE_LABELS[siteKey]}: đã kiểm tra {state.done.length}/{CHECKLIST_TOTAL} mục
      </p>
      {SITE_CHECKLIST.map((group) => (
        <div key={group.title}>
          <p className="text-xs font-semibold text-ink-700">{group.title}</p>
          <ul>
            {group.items.map((item) => (
              <li key={item.id}>
                {state.done.includes(item.id) ? '☑' : '☐'} {item.text}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {state.notes && <p className="whitespace-pre-wrap">Ghi chú: {state.notes}</p>}
    </div>
  )
}

export default function ReportPage() {
  const { sites, radius, mode, params } = useSites()
  const requested = params.get('groups')
  const weights = parseWeights(params.get('w'))
  const customer = customerInfo(params.get('c'))
  const keys = SITE_KEYS.filter((key) => sites[key].raw !== null)
  const valid = keys.filter((key) => sites[key].point)
  const data = { a: useSiteData(sites.a, radius, mode), b: useSiteData(sites.b, radius, mode) }
  const targets = useAsync(fetchTargetGroups, [])
  const groups = useMemo(() => {
    const wanted = (requested ?? '').split(',')
    const known = (targets.data ?? []).filter((item) => wanted.includes(item.code))
    return known.length > 0 ? known : (targets.data ?? []).slice(0, 1)
  }, [requested, targets.data])
  const groupKey = groups.map((item) => item.code).join(',')
  const gap = useAsync(() => (groupKey ? runMarketGap(groupKey.split(','), weights, customer.key) : Promise.resolve(null)), [groupKey, weightsParam(weights), customer.key], true)
  const startPoint = sites.a.point
  const endPoint = sites.b.point
  const route = useAsync(() => (startPoint && endPoint ? runRoute(startPoint, endPoint, mode) : Promise.resolve(null)), [sites.a.raw, sites.b.raw, mode], true)
  const validation = useAsync(fetchGapValidation, [])
  const parks = useAsync(() => fetchParks(FOCUS_PROVINCE), [])
  const communes = useCommuneOptions()
  const [mapReady, setMapReady] = useState(false)

  const buffers = { a: data.a.buffer.data, b: data.b.buffer.data }
  const shapes = useMemo(() => [buffers.a, buffers.b].flatMap((item) => (item ? [item.polygon] : [])), [buffers.a, buffers.b])
  const waiting =
    keys.some((key) => data[key].buffer.loading || data[key].zone.loading) ||
    route.loading ||
    targets.loading ||
    gap.loading ||
    (groupKey !== '' && !gap.data && !gap.error) ||
    validation.loading ||
    communes.loading ||
    parks.loading
  const ready = !waiting && (mapReady || valid.length === 0)

  useEffect(() => {
    const timer = window.setTimeout(() => setMapReady(true), MAP_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [])

  if (keys.length === 0 && !requested) {
    return (
      <div>
        <PageHeader title="Báo cáo vị trí" />
        <StatusPanel compact>
          Chưa có vị trí nào để lập báo cáo.{' '}
          <Link to="/map?tool=sites" className="font-medium text-brand-600 underline">
            Chọn vị trí trên bản đồ
          </Link>
        </StatusPanel>
      </div>
    )
  }

  const nameOf = (code: string | null) => communes.data?.items.find((item) => item.commune_code === code)?.commune_name ?? 'xã, phường chưa xác định'

  return (
    <article className="report mx-auto flex w-full max-w-[190mm] flex-col gap-5">
      <div className="print:hidden">
        <button
          type="button"
          disabled={!ready}
          onClick={() => window.print()}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {ready ? 'In hoặc lưu PDF' : 'Đang chuẩn bị báo cáo...'}
        </button>
      </div>
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-ink-900">Báo cáo vị trí, Đồng Nai</h1>
        <p className="text-sm text-ink-600">Lập ngày {new Date().toLocaleDateString('vi-VN')}. Dong Nai Market Intelligence.</p>
      </header>

      {keys.length > 0 && (
        <Section title="Vị trí">
          <ul className="flex flex-col gap-1 text-sm">
            {keys.map((key) => {
              const site = sites[key]
              const error = siteError(site, data[key].buffer)
              const near = site.point && nearestPark(site.point, parks.data?.items ?? [])
              return (
                <li key={key}>
                  <span className="font-medium" style={{ color: SITE_COLORS[key] }}>
                    {SITE_LABELS[key]}
                  </span>
                  {error ? (
                    <span role="alert" className="text-red-600">
                      : {error}
                    </span>
                  ) : (
                    <>
                      : {site.point && formatSite(site.point)}
                      {buffers[key] && `, ${nameOf(buffers[key].center_commune)}`}
                      {buffers[key]?.near_road && `, gần ${buffers[key].near_road}`}
                      {near && `. Khu công nghiệp gần nhất: ${near.park.name}, ≈${formatDecimal(near.km)} km`}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
          {valid.length > 0 && (
            <CommuneValueMap colors={{}} compact printable height="h-[24rem]" showLegend={false}>
              {valid.map((key) => {
                const buffer = buffers[key]
                const point = sites[key].point
                return [
                  buffer && <AreaLayer key={`area-${key}`} id={`site-${key}`} polygon={buffer.polygon} color={SITE_COLORS[key]} />,
                  point && <SiteMarker key={`marker-${key}`} point={point} label={key.toUpperCase()} color={SITE_COLORS[key]} />,
                ]
              })}
              <FitBounds shapes={shapes} />
              {!waiting && <MapIdle onIdle={() => setMapReady(true)} />}
            </CommuneValueMap>
          )}
        </Section>
      )}

      {valid.length > 0 && (
        <Section title={`Trong bán kính ${radius} km`}>
          <Table head={['Chỉ tiêu', ...valid.map((key) => SITE_LABELS[key])]} rows={radiusRows(valid, buffers)} />
        </Section>
      )}

      {valid.map((key) => {
        const { zone } = data[key]
        return (
          <Section key={key} title={`${SITE_LABELS[key]}: vùng ${mode === 'walk' ? 'đi bộ' : 'đi xe máy'}`}>
            {zone.error ? <p role="alert" className="text-sm text-red-600">{siteError(sites[key], zone)}</p> : zone.data && <Table head={['Thời gian', 'Diện tích (km²)', 'Dân số', 'Điểm quan tâm', 'Doanh nghiệp']} rows={zoneRows(zone.data)} />}
          </Section>
        )
      })}

      {startPoint && endPoint && (
        <Section title={`Đường đi từ A đến B bằng ${mode === 'walk' ? 'đi bộ' : 'xe máy'}`}>
          {route.error ? (
            <p role="alert" className="text-sm text-red-600">{siteErrorText(route.error, route.errorStatus)}</p>
          ) : (
            route.data && (
              <p className="text-sm text-ink-700">
                {formatDistance(route.data.distance_m)}, ≈{formatMinutes(route.data.minutes)}. Các đường chính: {mainRoads(route.data)}.
              </p>
            )
          )}
        </Section>
      )}

      <Section title={`Khoảng trống thị trường: ${groups.map((item) => item.label.toLowerCase()).join('; ')}`} long>
        {targets.error || gap.error ? (
          <Failure message={targets.error ?? gap.error ?? ''} />
        ) : (
          gap.data && (
            <>
              <p className="text-xs text-ink-600">
                Khách chính: {customer.label.toLowerCase()}. Trọng số {customer.part.toLowerCase()}, tiếp cận, cạnh tranh thấp: {weightsParam(gap.data.weights).replaceAll('-', '/')}. Xếp hạng {gap.data.rows.length} xã, phường; {gap.data.insufficient.length} nơi chưa đủ dữ liệu.
              </p>
              {valid.map((key) => buffers[key] && <CommuneRank key={key} siteKey={key} code={buffers[key].center_commune} name={nameOf(buffers[key].center_commune)} gap={gap.data!} />)}
              <Table
                head={['Xã, phường đứng đầu', 'Hạng', 'Điểm', 'Khoảng hạng', 'Điểm cùng loại']}
                rows={gap.data.rows.slice(0, TOP_ROWS).map((row) => [row.commune_name, row.rank, formatDecimal(row.score), row.best_rank === row.worst_rank ? row.rank : `${row.best_rank}–${row.worst_rank}`, formatInteger(row.existing)])}
              />
            </>
          )
        )}
      </Section>

      <Section title="Mô hình khớp thực tế đến đâu?">
        {validation.error ? (
          <Failure message={validation.error} />
        ) : (
          validation.data && (
            <>
              <p className="text-sm text-ink-700">{validationSummary(validation.data)}</p>
              <Table
                head={['Cửa hàng nằm trong 20 nơi đứng đầu', 'Mô hình', 'Bỏ trừ cạnh tranh', 'Mật độ dân số', 'Tổng dân số', 'Ngẫu nhiên']}
                rows={validation.data.chains.map((chain) => [`${chain.label} (${chain.stores})`, formatPercent(chain.top20.model), formatPercent(chain.top20.no_competition), formatPercent(chain.top20.density), formatPercent(chain.top20.population), formatPercent(chain.top20.random)])}
              />
            </>
          )
        )}
      </Section>

      {valid.length > 0 && (
        <Section title="Khảo sát thực địa" long>
          {valid.map((key) => (
            <ChecklistSummary key={key} siteKey={key} raw={sites[key].raw ?? ''} />
          ))}
        </Section>
      )}

    </article>
  )
}
