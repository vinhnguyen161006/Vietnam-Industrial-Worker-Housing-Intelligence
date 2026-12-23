import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { HeatMatrix, MultiRadar } from '../components/charts/AnalyticsCharts'
import ChartFrame from '../components/charts/ChartFrame'
import GroupedBars from '../components/charts/GroupedBars'
import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import CommuneValueMap from '../components/map/CommuneValueMap'
import DataTable, { type Column } from '../components/tables/DataTable'
import { useAsync } from '../hooks/useAsync'
import { useCommuneOptions } from '../hooks/useCommuneOptions'
import { compareCommunes } from '../services/platformService'
import { INDUSTRIES, POI_GROUPS, ROAD_CLASSES } from '../types/market'
import type { CommuneStats } from '../types/platform'
import { formatDecimal, formatInteger } from '../utils/format'
import { insightText } from '../utils/insightText'
import { INDUSTRY_LABELS, POI_GROUP_LABELS, ROAD_CLASS_LABELS, UNIT_TYPE_LABELS } from '../utils/labels'

const PALETTE = ['#2563eb', '#ea580c', '#0d9488', '#7c3aed']
const MAX = 4

interface Indicator {
  key: string
  label: string
  read: (item: CommuneStats) => string | number | null
  show: (item: CommuneStats) => string
}

const INDICATORS: Indicator[] = [
  { key: 'type', label: 'Loại đơn vị', read: (item) => UNIT_TYPE_LABELS[item.unit_type] ?? item.unit_type, show: (item) => UNIT_TYPE_LABELS[item.unit_type] ?? item.unit_type },
  { key: 'population', label: 'Dân số', read: (item) => item.population, show: (item) => formatInteger(item.population) },
  { key: 'area', label: 'Diện tích (km²)', read: (item) => item.area_km2, show: (item) => formatDecimal(item.area_km2) },
  { key: 'density', label: 'Mật độ (≈ người/km²)', read: (item) => item.density, show: (item) => formatInteger(item.density) },
  { key: 'pois', label: 'Điểm quan tâm', read: (item) => item.poi_total, show: (item) => formatInteger(item.poi_total) },
  { key: 'companies', label: 'Doanh nghiệp', read: (item) => item.company_total, show: (item) => formatInteger(item.company_total) },
  { key: 'companies_km2', label: 'Doanh nghiệp/km²', read: (item) => item.companies_per_km2, show: (item) => formatDecimal(item.companies_per_km2) },
  { key: 'companies_1000', label: 'Doanh nghiệp/1.000 dân', read: (item) => item.companies_per_1000_people, show: (item) => formatDecimal(item.companies_per_1000_people) },
  { key: 'parks', label: 'Khu công nghiệp', read: (item) => item.parks, show: (item) => formatInteger(item.parks) },
  { key: 'road', label: 'Chiều dài đường (km)', read: (item) => item.road_km_total, show: (item) => formatDecimal(item.road_km_total) },
]

const RADAR_AXES: { label: string; read: (item: CommuneStats) => number | null }[] = [
  { label: 'Dân số', read: (item) => item.population },
  { label: 'Mật độ', read: (item) => item.density },
  { label: 'Điểm quan tâm', read: (item) => item.poi_total },
  { label: 'Doanh nghiệp', read: (item) => item.company_total },
  { label: 'Đường (km)', read: (item) => item.road_km_total },
  { label: 'Khu công nghiệp', read: (item) => item.parks },
]

export default function ComparePage() {
  const [params, setParams] = useSearchParams()
  const communes = useCommuneOptions()
  const codes = useMemo(() => (params.get('communes') ?? '').split(',').filter((code) => /^\d{5}$/.test(code)).slice(0, MAX), [params])
  const key = codes.join(',')
  const result = useAsync(() => (codes.length >= 2 ? compareCommunes(codes) : Promise.resolve(null)), [key])

  function setCodes(next: string[]) {
    setParams((previous) => {
      const copy = new URLSearchParams(previous)
      if (next.length) copy.set('communes', next.join(','))
      else copy.delete('communes')
      return copy
    }, { replace: true })
  }

  const names = Object.fromEntries(communes.options.map((option) => [option.value, option.label]))
  const colors = Object.fromEntries(codes.map((code, index) => [code, PALETTE[index]]))
  const available = communes.options.filter((option) => !codes.includes(option.value))

  const content = () => {
    if (codes.length < 2) return <StatusPanel compact>Chọn từ 2 đến 4 xã, phường để so sánh.</StatusPanel>
    if (result.loading && !result.data) return <StatusPanel compact>Đang so sánh...</StatusPanel>
    if (result.error || !result.data) {
      return (
        <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: result.reload }}>
          Không so sánh được: {result.error ?? 'không có dữ liệu'}
        </StatusPanel>
      )
    }
    const items = result.data.communes
    const categories = items.map((item) => item.commune_name)
    const tableColumns: Column<Indicator>[] = [
      { key: 'label', header: 'Chỉ tiêu', value: (row) => row.label },
      ...items.map<Column<Indicator>>((item) => ({ key: item.commune_code, header: item.commune_name, value: (row) => row.read(item), align: 'right', render: (row) => row.show(item) })),
    ]
    const poiCodes = POI_GROUPS.filter((code) => items.some((item) => (item.poi_counts[code] ?? 0) > 0))
    const industryCodes = INDUSTRIES.filter((code) => items.some((item) => (item.company_counts[code] ?? 0) > 0))
    const radarAxes = RADAR_AXES.filter((axis) => items.some((item) => (axis.read(item) ?? 0) > 0))
    const radarMax = radarAxes.map((axis) => Math.max(...items.map((item) => axis.read(item) ?? 0)))
    const radarValues = items.map((item) => radarAxes.map((axis, index) => (radarMax[index] > 0 ? ((axis.read(item) ?? 0) / radarMax[index]) * 100 : 0)))
    return (
      <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((item, index) => (
            <section key={item.commune_code} aria-label={item.commune_name} className="rounded-xl border border-ink-100 bg-white p-4 shadow-card" style={{ borderTopColor: PALETTE[index], borderTopWidth: 4 }}>
              <h2 className="text-base font-semibold text-ink-900">{item.commune_name}</h2>
              <p className="text-xs text-ink-500">{UNIT_TYPE_LABELS[item.unit_type] ?? item.unit_type}</p>
              <p className="mt-2 text-xl font-semibold tabular-nums">{item.population === null ? '—' : formatInteger(item.population)}</p>
              <p className="text-xs text-ink-500">người · mật độ ≈{formatInteger(item.density)}/km²</p>
              <Link to={`/map?commune=${item.commune_code}`} className="mt-2 inline-block text-xs font-medium text-brand-600 hover:underline">
                Xem trên bản đồ
              </Link>
            </section>
          ))}
        </div>
        <div className="mt-4">
          <DataTable title="Bảng so sánh chỉ tiêu" columns={tableColumns} rows={INDICATORS} rowKey={(row) => row.key} fileName="so-sanh-khu-vuc.csv" pageSize={20} searchable={false} />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <ChartFrame title="Dân số" columns={['Xã, phường', 'Dân số']} rows={items.map((item) => [item.commune_name, formatInteger(item.population)])}>
            <GroupedBars ariaLabel="So sánh dân số" categories={categories} series={[{ name: 'Dân số', color: '#2563eb', values: items.map((item) => item.population ?? 0) }]} />
          </ChartFrame>
          <ChartFrame title="Mật độ dân số" columns={['Xã, phường', 'Mật độ']} rows={items.map((item) => [item.commune_name, formatInteger(item.density)])}>
            <GroupedBars ariaLabel="So sánh mật độ dân số" categories={categories} series={[{ name: 'Mật độ (≈ người/km²)', color: '#0d9488', values: items.map((item) => item.density ?? 0) }]} />
          </ChartFrame>
          <ChartFrame title="Cơ cấu điểm quan tâm" columns={['Nhóm', ...categories]} rows={poiCodes.map((code) => [POI_GROUP_LABELS[code], ...items.map((item) => formatInteger(item.poi_counts[code] ?? 0))])}>
            <GroupedBars ariaLabel="So sánh điểm quan tâm theo nhóm" categories={poiCodes.map((code) => POI_GROUP_LABELS[code])} series={items.map((item, index) => ({ name: item.commune_name, color: PALETTE[index], values: poiCodes.map((code) => item.poi_counts[code] ?? 0) }))} />
          </ChartFrame>
          <ChartFrame title="Cơ cấu doanh nghiệp theo ngành" columns={['Ngành', ...categories]} rows={industryCodes.map((code) => [INDUSTRY_LABELS[code], ...items.map((item) => formatInteger(item.company_counts[code] ?? 0))])}>
            <GroupedBars ariaLabel="So sánh doanh nghiệp theo ngành" categories={industryCodes.map((code) => INDUSTRY_LABELS[code])} series={items.map((item, index) => ({ name: item.commune_name, color: PALETTE[index], values: industryCodes.map((code) => item.company_counts[code] ?? 0) }))} />
          </ChartFrame>
          <ChartFrame title="Chiều dài đường theo cấp (km)" columns={['Cấp đường', ...categories]} rows={ROAD_CLASSES.map((code) => [ROAD_CLASS_LABELS[code], ...items.map((item) => formatDecimal(item.road_km[code] ?? 0))])}>
            <GroupedBars ariaLabel="So sánh chiều dài đường" categories={ROAD_CLASSES.map((code) => ROAD_CLASS_LABELS[code])} series={items.map((item, index) => ({ name: item.commune_name, color: PALETTE[index], values: ROAD_CLASSES.map((code) => item.road_km[code] ?? 0) }))} />
          </ChartFrame>
          <section aria-label="Bản đồ so sánh" className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <h2 className="mb-2 text-base font-semibold text-ink-900">Vị trí các xã, phường</h2>
            <CommuneValueMap colors={colors} highlighted={codes} compact height="h-72" showLegend={false} />
          </section>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <ChartFrame title="Hồ sơ chỉ tiêu" subtitle="Mỗi chỉ tiêu tính theo % giá trị cao nhất trong các xã, phường đã chọn" columns={['Chỉ tiêu', ...categories]} rows={radarAxes.map((axis, index) => [axis.label, ...items.map((_, itemIndex) => `${formatInteger(radarValues[itemIndex][index])}%`)])}>
            <MultiRadar ariaLabel="Radar so sánh đa chỉ số" indicators={radarAxes.map((axis) => axis.label)} series={items.map((item, index) => ({ name: item.commune_name, color: PALETTE[index], values: radarValues[index] }))} />
          </ChartFrame>
          <ChartFrame title="Heatmap chỉ tiêu theo xã, phường" subtitle="% so với giá trị cao nhất trong các xã, phường đã chọn" columns={['Xã, phường', ...radarAxes.map((axis) => axis.label)]} rows={items.map((item, index) => [item.commune_name, ...radarValues[index].map((value) => `${formatInteger(value)}%`)])}>
            <HeatMatrix ariaLabel="Heatmap so sánh chỉ tiêu" rows={categories} columns={radarAxes.map((axis) => axis.label)} values={radarValues} formatValue={(value) => `${formatInteger(value)}%`} />
          </ChartFrame>
        </div>
        <section aria-label="Nhận xét" className="mt-4 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
          <h2 className="mb-2 text-base font-semibold text-ink-900">Nhận xét</h2>
          {result.data.insights.length === 0 ? <p className="text-sm text-ink-500">Các xã, phường đã chọn không khác biệt rõ ở chỉ tiêu nào.</p> : (
            <ul className="flex flex-col gap-1.5 text-sm text-ink-800">
              {result.data.insights.map((insight) => (
                <li key={insight.key}>{insightText(insight)}</li>
              ))}
            </ul>
          )}
        </section>
      </>
    )
  }

  return (
    <div>
      <PageHeader title="So sánh khu vực" subtitle="So sánh 2 đến 4 xã, phường Đồng Nai" />
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-ink-100 bg-white p-3 shadow-card">
        <label className="flex min-w-48 flex-col gap-1 text-xs font-medium text-ink-600">
          Thêm xã, phường
          <select
            value=""
            disabled={codes.length >= MAX}
            onChange={(event) => event.target.value && setCodes([...codes, event.target.value])}
            className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900 disabled:opacity-50"
          >
            <option value="">{codes.length >= MAX ? 'Đã đủ 4 khu vực' : 'Chọn...'}</option>
            {available.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <ul className="flex flex-wrap items-center gap-2" aria-label="Khu vực đã chọn">
          {codes.map((code, index) => (
            <li key={code} className="flex items-center gap-1.5 rounded-full px-3 py-1 text-sm text-white" style={{ backgroundColor: PALETTE[index] }}>
              {names[code] ?? code}
              <button type="button" aria-label={`Bỏ ${names[code] ?? code}`} onClick={() => setCodes(codes.filter((item) => item !== code))} className="font-bold">
                ✕
              </button>
            </li>
          ))}
        </ul>
        {codes.length > 0 && (
          <button type="button" onClick={() => setCodes([])} className="ml-auto rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
            Bỏ chọn tất cả
          </button>
        )}
      </div>
      {content()}
    </div>
  )
}
