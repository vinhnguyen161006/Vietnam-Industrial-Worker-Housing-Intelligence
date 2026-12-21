import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import DataTable, { type Column } from '../components/tables/DataTable'
import { useAsync } from '../hooks/useAsync'
import { fetchCompanies, fetchPois } from '../services/marketService'
import { deleteRecord, fetchDatasets, fetchHistory, fetchQuality, importDataset, updateRecord, verifyRecord } from '../services/platformService'
import type { CompanyItem, PoiItem } from '../types/market'
import type { DatasetId, ImportReport } from '../types/platform'
import { formatDate, formatInteger, formatPercent } from '../utils/format'
import { DATASET_LABELS, INDUSTRY_LABELS, POI_GROUP_LABELS, QUALITY_LABELS } from '../utils/labels'

const IMPORT_TARGETS = [
  { value: 'pois', label: 'Điểm quan tâm', columns: 'name, category, subtype, lat, lng' },
  { value: 'companies', label: 'Doanh nghiệp', columns: 'name, industry, industry_code, address, tax_code, location_type, lat, lng' },
  { value: 'population', label: 'Dân số xã, phường', columns: 'commune_code, population, year' },
] as const

type Kind = 'pois' | 'companies'

function ImportWizard({ onCommitted }: { onCommitted: () => void }) {
  const [dataset, setDataset] = useState<(typeof IMPORT_TARGETS)[number]['value']>('pois')
  const [file, setFile] = useState<File | null>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const target = IMPORT_TARGETS.find((item) => item.value === dataset)

  async function run(mode: 'preview' | 'commit') {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const result = await importDataset(dataset, mode, file)
      setReport(result)
      if (result.committed) onCommitted()
    } catch (failure) {
      setReport(null)
      setError(failure instanceof Error ? failure.message : 'Lỗi không xác định')
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setFile(null)
    setReport(null)
    setError(null)
    if (input.current) input.current.value = ''
  }

  return (
    <section aria-label="Nhập dữ liệu" className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
      <h2 className="text-base font-semibold text-ink-900">Nhập dữ liệu</h2>
      <ol className="flex flex-col gap-3 text-sm text-ink-700">
        <li className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
            1. Loại dữ liệu
            <select
              value={dataset}
              onChange={(event) => {
                setDataset(event.target.value as typeof dataset)
                setReport(null)
              }}
              className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-normal text-ink-900"
            >
              {IMPORT_TARGETS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-ink-500">Cột cần có: {target?.columns}. Chấp nhận CSV, GeoJSON, GeoPackage hoặc Shapefile nén zip, tối đa 20 MB.</p>
        </li>
        <li>
          <label className="flex flex-col gap-1 text-xs font-medium text-ink-600">
            2. Chọn tệp
            <input
              ref={input}
              type="file"
              accept=".csv,.geojson,.json,.gpkg,.zip"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null)
                setReport(null)
                setError(null)
              }}
              className="text-sm font-normal"
            />
          </label>
        </li>
        <li className="flex flex-wrap gap-2">
          <button type="button" disabled={!file || busy} onClick={() => run('preview')} className="rounded-lg border border-ink-200 px-4 py-1.5 text-sm font-medium text-ink-800 hover:bg-ink-50 disabled:opacity-50">
            3. Xem trước
          </button>
          <button type="button" disabled={!file || busy || !report || report.rows_failed > 0 || report.committed} onClick={() => run('commit')} className="rounded-lg bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            4. Nạp vào hệ thống
          </button>
          <button type="button" onClick={reset} className="rounded-lg border border-ink-200 px-4 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
            Làm lại
          </button>
        </li>
      </ol>
      {busy && <p className="text-sm text-ink-500">Đang xử lý tệp...</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {report && (
        <div aria-live="polite" className="flex flex-col gap-2">
          <p className={`rounded-lg px-3 py-2 text-sm ${report.committed ? 'bg-emerald-50 text-emerald-800' : report.rows_failed > 0 ? 'bg-amber-50 text-amber-900' : 'bg-ink-50 text-ink-800'}`}>
            {report.committed
              ? `Đã nạp ${formatInteger(report.rows_ok)} dòng.`
              : `Tệp ${report.file_name}: ${formatInteger(report.rows_ok)}/${formatInteger(report.rows_total)} dòng hợp lệ${report.rows_failed > 0 ? `, ${formatInteger(report.rows_failed)} dòng lỗi. Sửa tệp rồi xem trước lại; chưa có gì được ghi.` : '. Sẵn sàng nạp.'}`}
          </p>
          {report.errors.length > 0 && (
            <ul className="max-h-52 overflow-y-auto rounded-lg border border-ink-100 text-sm">
              {report.errors.map((issue, index) => (
                <li key={index} className="flex gap-3 border-b border-ink-100 px-3 py-1.5 last:border-b-0">
                  <span className="w-16 shrink-0 text-ink-500">{issue.row ? `Dòng ${issue.row}` : 'Tệp'}</span>
                  <span className="w-20 shrink-0 text-ink-500">{issue.field ?? ''}</span>
                  <span>{issue.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

function RecordTable({ kind, onChanged }: { kind: Kind; onChanged: () => void }) {
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const pois = useAsync(() => (kind === 'pois' ? fetchPois({ page_size: 500 }) : Promise.resolve(null)), [kind, version])
  const companies = useAsync(() => (kind === 'companies' ? fetchCompanies({ page_size: 500 }) : Promise.resolve(null)), [kind, version])
  const state = kind === 'pois' ? pois : companies

  async function act(action: 'verify' | 'delete' | 'rename', id: number, name: string) {
    setMessage(null)
    try {
      if (action === 'verify') await verifyRecord(kind, id)
      if (action === 'delete') {
        if (!window.confirm(`Xóa “${name}”? Thao tác này không hoàn tác được.`)) return
        await deleteRecord(kind, id)
      }
      if (action === 'rename') {
        const next = window.prompt('Tên mới', name)
        if (!next || next.trim() === name) return
        await updateRecord(kind, id, { name: next.trim() })
      }
      setVersion((value) => value + 1)
      onChanged()
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : 'Lỗi không xác định')
    }
  }

  function actions(id: number, name: string, verified: string | null) {
    return (
      <div className="flex gap-2 whitespace-nowrap text-xs">
        <button type="button" onClick={() => navigate(`/map?${kind === 'pois' ? 'poi' : 'company'}=${id}`)} className="text-brand-600 hover:underline">Bản đồ</button>
        <button type="button" onClick={() => act('rename', id, name)} className="text-brand-600 hover:underline">Sửa tên</button>
        <button type="button" disabled={Boolean(verified)} onClick={() => act('verify', id, name)} className="text-emerald-700 hover:underline disabled:text-ink-400 disabled:no-underline">{verified ? 'Đã kiểm chứng' : 'Xác nhận'}</button>
        <button type="button" onClick={() => act('delete', id, name)} className="text-red-600 hover:underline">Xóa</button>
      </div>
    )
  }

  const poiColumns: Column<PoiItem>[] = [
    { key: 'name', header: 'Tên', value: (row) => row.name ?? 'Chưa có tên' },
    { key: 'group', header: 'Nhóm', value: (row) => POI_GROUP_LABELS[row.category] },
    { key: 'commune', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'verified', header: 'Kiểm chứng', value: (row) => row.verified_at, render: (row) => formatDate(row.verified_at) },
    { key: 'actions', header: 'Thao tác', value: () => null, render: (row) => actions(row.id, row.name ?? '', row.verified_at) },
  ]
  const companyColumns: Column<CompanyItem>[] = [
    { key: 'name', header: 'Tên', value: (row) => row.name },
    { key: 'industry', header: 'Ngành', value: (row) => INDUSTRY_LABELS[row.industry_code] },
    { key: 'commune', header: 'Xã, phường', value: (row) => row.commune_name },
    { key: 'verified', header: 'Kiểm chứng', value: (row) => row.verified_at, render: (row) => formatDate(row.verified_at) },
    { key: 'actions', header: 'Thao tác', value: () => null, render: (row) => actions(row.id, row.name, row.verified_at) },
  ]

  if (state.loading && !state.data) return <StatusPanel compact>Đang tải bản ghi...</StatusPanel>
  if (state.error || !state.data) {
    return (
      <StatusPanel compact tone="error" action={{ label: 'Thử lại', onClick: state.reload }}>
        Không tải được bản ghi: {state.error}
      </StatusPanel>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {message && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{message}</p>}
      {kind === 'pois' && pois.data && <DataTable title="Điểm quan tâm" columns={poiColumns} rows={pois.data.items} rowKey={(row) => String(row.id)} fileName="quan-ly-diem-quan-tam.csv" />}
      {kind === 'companies' && companies.data && <DataTable title="Doanh nghiệp" columns={companyColumns} rows={companies.data.items} rowKey={(row) => String(row.id)} fileName="quan-ly-doanh-nghiep.csv" />}
      {state.data.total > 500 && <p className="text-xs text-ink-500">Hiển thị 500 trong {formatInteger(state.data.total)} bản ghi; dùng ô tìm trong bảng hoặc trang phân tích để lọc.</p>}
    </div>
  )
}

export default function AdminPage() {
  const [tab, setTab] = useState<Kind>('pois')
  const [version, setVersion] = useState(0)
  const datasets = useAsync(fetchDatasets, [version])
  const checks = useAsync(async () => Promise.all((['pois', 'companies'] as DatasetId[]).map(async (id) => ({ id, quality: await fetchQuality(id) }))), [version])
  const history = useAsync(async () => {
    const lists = await Promise.all((['pois', 'companies', 'population'] as DatasetId[]).map((id) => fetchHistory(id)))
    const seen = new Set<number>()
    return lists.flat().filter((run) => (seen.has(run.id) ? false : seen.add(run.id))).sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 15)
  }, [version])
  const refresh = () => setVersion((value) => value + 1)

  const pois = datasets.data?.find((item) => item.id === 'pois')
  const companies = datasets.data?.find((item) => item.id === 'companies')

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Quản lý dữ liệu" subtitle="Nhập, chỉnh sửa và kiểm chứng dữ liệu điểm quan tâm, doanh nghiệp" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Điểm quan tâm" value={formatInteger(pois?.records)} />
        <KpiCard label="Doanh nghiệp" value={formatInteger(companies?.records)} />
        <KpiCard label="Lần nạp gần nhất" value={formatDate(history.data?.[0]?.started_at)} />
        <KpiCard label="Lần nạp lỗi" value={formatInteger(history.data?.filter((run) => run.status !== 'success').length)} />
      </div>
      <ImportWizard onCommitted={refresh} />
      <section aria-label="Bản ghi" className="flex flex-col gap-3">
        <div role="tablist" aria-label="Loại bản ghi" className="flex gap-2">
          {(
            [
              ['pois', 'Điểm quan tâm'],
              ['companies', 'Doanh nghiệp'],
            ] as const
          ).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === key ? 'bg-brand-600 text-white' : 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50'}`}>
              {label}
            </button>
          ))}
        </div>
        <RecordTable key={tab} kind={tab} onChanged={refresh} />
      </section>
      <section aria-label="Kiểm tra dữ liệu" className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Kiểm tra dữ liệu</h2>
        {checks.data ? (
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {checks.data.map(({ id, quality }) => (
              <div key={id}>
                <h3 className="text-sm font-medium text-ink-900">{DATASET_LABELS[id]}</h3>
                <dl className="text-sm">
                  {quality.metrics.map((metric) => (
                    <div key={metric.key} className="flex justify-between border-b border-ink-100 py-1">
                      <dt className="text-ink-600">{QUALITY_LABELS[metric.key].label}</dt>
                      <dd className="tabular-nums">{metric.value === null ? '—' : formatPercent(metric.value)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-ink-500">{checks.error ?? 'Đang kiểm tra...'}</p>
        )}
      </section>
      <section aria-label="Lịch sử nhập" className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
        <h2 className="text-base font-semibold text-ink-900">Lịch sử nhập dữ liệu</h2>
        {history.data && history.data.length > 0 ? (
          <ul className="mt-2 divide-y divide-ink-100 text-sm">
            {history.data.map((run) => (
              <li key={run.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span>
                  {formatDate(run.started_at)} · {DATASET_LABELS[(run.dataset ?? 'pois') as DatasetId] ?? run.dataset}
                  {run.file_name ? ` · ${run.file_name}` : ''}
                  {run.user_email ? ` · ${run.user_email}` : ''}
                </span>
                <span className={run.status === 'success' ? 'text-emerald-700' : 'text-red-600'}>
                  {run.status === 'success' ? 'Thành công' : 'Thất bại'} · {formatInteger(run.rows_ok)} đạt, {formatInteger(run.rows_failed)} lỗi
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-500">Chưa có lần nhập nào.</p>
        )}
      </section>
    </div>
  )
}
