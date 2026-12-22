import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import BarList from '../components/charts/BarList'
import ChartFrame from '../components/charts/ChartFrame'
import Donut from '../components/charts/Donut'
import FilterBar, { FilterNumber, FilterSelect } from '../components/common/FilterBar'
import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import CommuneValueMap from '../components/map/CommuneValueMap'
import DataTable, { type Column } from '../components/tables/DataTable'
import { useAsync } from '../hooks/useAsync'
import { useUrlFilters } from '../hooks/useUrlFilters'
import { fetchPopulation } from '../services/platformService'
import type { PopulationRow } from '../types/platform'
import { formatDecimal, formatInteger } from '../utils/format'
import { CONFIDENCE_LABELS, UNIT_TYPE_LABELS } from '../utils/labels'

const KEYS = ['year', 'unit_type', 'min_density', 'max_density', 'min_population', 'max_population'] as const
const UNIT_COLORS: Record<string, string> = { ward: '#2563eb', commune: '#0d9488', special_zone: '#a16207' }

function numberOrUndefined(value: string): number | undefined {
  if (value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export default function PopulationPage() {
  const navigate = useNavigate()
  const filters = useUrlFilters(KEYS)
  const [mode, setMode] = useState<'population' | 'density'>('population')
  const [selected, setSelected] = useState<string | null>(null)
  const query = {
    year: numberOrUndefined(filters.get('year')),
    unit_type: filters.get('unit_type') || undefined,
    min_density: numberOrUndefined(filters.get('min_density')),
    max_density: numberOrUndefined(filters.get('max_density')),
    min_population: numberOrUndefined(filters.get('min_population')),
    max_population: numberOrUndefined(filters.get('max_population')),
  }
  const result = useAsync(() => fetchPopulation(query), [JSON.stringify(query)])

  const values = useMemo(
    () => Object.fromEntries((result.data?.rows ?? []).map((row) => [row.commune_code, mode === 'population' ? row.population : row.density])),
    [result.data, mode],
  )
  const columns: Column<PopulationRow>[] = [
    { key: 'name', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'type', header: 'Loại', value: (row) => UNIT_TYPE_LABELS[row.unit_type] ?? row.unit_type },
    { key: 'population', header: 'Dân số', value: (row) => row.population, align: 'right', render: (row) => formatInteger(row.population) },
    { key: 'area', header: 'Diện tích (km²)', value: (row) => row.area_km2, align: 'right', render: (row) => formatDecimal(row.area_km2) },
    { key: 'density', header: 'Mật độ (≈ người/km²)', value: (row) => row.density, align: 'right', render: (row) => formatInteger(row.density) },
    { key: 'prank', header: 'Hạng dân số', value: (row) => row.population_rank, align: 'right' },
    { key: 'drank', header: 'Hạng mật độ', value: (row) => row.density_rank, align: 'right' },
  ]

  const body = () => {
    if (result.loading && !result.data) return <StatusPanel>Đang tải dữ liệu dân số...</StatusPanel>
    if (result.error || !result.data) {
      return (
        <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: result.reload }}>
          Không tải được dữ liệu dân số: {result.error ?? 'không có dữ liệu'}
        </StatusPanel>
      )
    }
    const data = result.data
    const rows = data.rows
    const topPopulation = [...rows].filter((row) => row.population !== null).sort((a, b) => (b.population ?? 0) - (a.population ?? 0)).slice(0, 10)
    const topDensity = [...rows].filter((row) => row.density !== null).sort((a, b) => (b.density ?? 0) - (a.density ?? 0)).slice(0, 10)
    const unitData = data.by_unit_type.map((item) => ({ id: item.unit_type, label: UNIT_TYPE_LABELS[item.unit_type] ?? item.unit_type, value: item.population, color: UNIT_COLORS[item.unit_type] }))
    const card = rows.find((row) => row.commune_code === selected)
    return (
      <>
        {rows.length === 0 && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Không có xã, phường nào khớp bộ lọc. Hãy nới điều kiện lọc.</p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <KpiCard label="Tổng dân số" value={formatInteger(data.total_population)} detail={`Năm ${data.year ?? '—'}`} />
          <KpiCard label="Mật độ trung bình" value={data.average_density === null ? '—' : `≈${formatInteger(data.average_density)}`} detail="người/km²" />
          <KpiCard label="Số xã, phường" value={formatInteger(data.units)} />
          <KpiCard label="Đông dân nhất" value={data.highest_population?.commune_name ?? '—'} detail={data.highest_population ? `${formatInteger(data.highest_population.value)} người` : undefined} />
          <KpiCard label="Mật độ cao nhất" value={data.highest_density?.commune_name ?? '—'} detail={data.highest_density ? `≈${formatInteger(data.highest_density.value)} người/km²` : undefined} />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section aria-label="Bản đồ dân số" className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink-900">Bản đồ theo xã, phường</h2>
              <div role="radiogroup" aria-label="Chỉ số tô màu" className="flex gap-1 text-xs">
                {(
                  [
                    ['population', 'Dân số'],
                    ['density', 'Mật độ'],
                  ] as const
                ).map(([key, label]) => (
                  <button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => setMode(key)} className={`rounded-md px-2.5 py-1 font-medium ${mode === key ? 'bg-brand-600 text-white' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <CommuneValueMap values={values} legendTitle={mode === 'population' ? 'Dân số (người)' : 'Mật độ (người/km²)'} ramp="blue" selected={selected} onSelect={setSelected} compact height="h-96" />
            {card ? (
              <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-800" aria-live="polite">
                <strong>{card.commune_name}</strong>: {formatInteger(card.population)} người, mật độ ≈{formatInteger(card.density)} người/km², hạng dân số {card.population_rank ?? '—'}.{' '}
                <button type="button" onClick={() => navigate(`/map?commune=${card.commune_code}`)} className="font-medium text-brand-600 hover:underline">
                  Xem trên bản đồ
                </button>
              </p>
            ) : (
              <p className="text-xs text-ink-500">Chọn một xã, phường trên bản đồ để xem thẻ thông tin.</p>
            )}
          </section>
          <ChartFrame title="Cơ cấu dân số theo loại đơn vị" columns={['Loại', 'Số đơn vị', 'Dân số']} rows={data.by_unit_type.map((item) => [UNIT_TYPE_LABELS[item.unit_type] ?? item.unit_type, formatInteger(item.units), formatInteger(item.population)])}>
            <Donut ariaLabel="Dân số theo loại đơn vị" data={unitData} />
          </ChartFrame>
          <ChartFrame title="Mười xã, phường đông dân nhất" columns={['Xã, phường', 'Dân số']} rows={topPopulation.map((row) => [row.commune_name, formatInteger(row.population)])}>
            <BarList ariaLabel="Mười xã, phường đông dân nhất" data={topPopulation.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.population ?? 0 }))} unit="người" onSelect={(datum) => setSelected(datum.id ?? null)} />
          </ChartFrame>
          <ChartFrame title="Mười xã, phường mật độ cao nhất" columns={['Xã, phường', 'Mật độ']} rows={topDensity.map((row) => [row.commune_name, formatInteger(row.density)])}>
            <BarList ariaLabel="Mười xã, phường mật độ cao nhất" color="#0d9488" data={topDensity.map((row) => ({ id: row.commune_code, label: row.commune_name, value: row.density ?? 0 }))} unit="người/km²" onSelect={(datum) => setSelected(datum.id ?? null)} />
          </ChartFrame>
        </div>
        <div className="mt-4">
          <DataTable title="Bảng dữ liệu dân số" columns={columns} rows={rows} rowKey={(row) => row.commune_code} fileName="dan-so-xa-phuong.csv" onRowClick={(row) => setSelected(row.commune_code)} />
        </div>
        <section aria-label="Phương pháp" className="mt-4 rounded-xl border border-ink-100 bg-white p-4 text-sm text-ink-700 shadow-card">
          <h2 className="mb-1 text-base font-semibold text-ink-900">Phương pháp và giới hạn</h2>
          <p>
            Dân số xã, phường là quy mô dân số (thường trú và tạm trú) chốt 31/12/2024 theo Công văn 2896/BNV-CQĐP của Bộ Nội vụ, qua bảng tổng hợp thứ cấp (mức tin cậy {data.confidence_level ? CONFIDENCE_LABELS[data.confidence_level] : '—'}). Số này khác dân số trung bình của Niên giám thống kê. Mật độ chia cho diện tích theo ranh giới bản đồ nên kèm dấu ≈. Hiện chỉ có dữ liệu một mốc.
          </p>
        </section>
      </>
    )
  }

  return (
    <div>
      <PageHeader title="Phân tích dân số" subtitle="Dân số và mật độ 95 xã, phường của Đồng Nai" />
      <FilterBar onReset={filters.reset}>
        <FilterSelect label="Năm" value={filters.get('year')} options={(result.data?.years ?? []).map((year) => ({ value: String(year), label: String(year) }))} onChange={(value) => filters.set('year', value)} allLabel="Mới nhất" />
        <FilterSelect label="Loại đơn vị" value={filters.get('unit_type')} options={['ward', 'commune'].map((value) => ({ value, label: UNIT_TYPE_LABELS[value] }))} onChange={(value) => filters.set('unit_type', value)} />
        <FilterNumber label="Mật độ từ" value={filters.get('min_density')} onChange={(value) => filters.set('min_density', value)} />
        <FilterNumber label="Mật độ đến" value={filters.get('max_density')} onChange={(value) => filters.set('max_density', value)} />
        <FilterNumber label="Dân số từ" value={filters.get('min_population')} onChange={(value) => filters.set('min_population', value)} />
        <FilterNumber label="Dân số đến" value={filters.get('max_population')} onChange={(value) => filters.set('max_population', value)} />
      </FilterBar>
      {body()}
    </div>
  )
}
