import { useState } from 'react'

import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import KpiCard from '../components/dashboard/KpiCard'
import DataTable, { type Column } from '../components/tables/DataTable'
import { useAsync } from '../hooks/useAsync'
import { fetchDatasets, fetchHistory, fetchQuality } from '../services/platformService'
import type { DatasetId, DatasetItem } from '../types/platform'
import { formatDate, formatInteger, formatPercent } from '../utils/format'
import { CONFIDENCE_LABELS, DATASET_LABELS, DATASET_NOTES, OPTIONAL_FIELD_LABELS, QUALITY_LABELS } from '../utils/labels'

const LIMITATIONS = [
  'Dân số xã, phường lấy từ bảng tổng hợp thứ cấp của Công văn 2896/BNV-CQĐP (mốc 31/12/2024, gồm thường trú và tạm trú), chưa đối chiếu với bản gốc có chữ ký; ước tính WorldPop lệch trung vị khoảng 16% theo từng xã nên không dùng làm số chính.',
  'Danh sách doanh nghiệp chính thức không có địa chỉ và mã số thuế; phần lớn điểm đặt tại vị trí khu công nghiệp.',
  'Điểm quan tâm và đường lấy từ OpenStreetMap nên mức đầy đủ khác nhau giữa các khu vực.',
  'Phân loại ngành doanh nghiệp theo từ khóa trong mô tả dự án, có thể chưa chính xác (mức tin cậy C).',
  'Số xã, phường theo cấu trúc hành chính 2025 (phiên bản 2025-07-01); thay đổi hành chính sau đó chưa được áp dụng.',
]

const METHODS = [
  'Ranh giới: bộ dữ liệu ranh giới hành chính giấy phép MIT, ghim theo một phiên bản cố định.',
  'Dân số: nhập bảng 95 xã, phường của Công văn 2896/BNV-CQĐP; tổng 4.491.408 khớp Nghị quyết 202/2025/QH15. WorldPop R2025A được cộng theo ranh giới để đối chiếu.',
  'Điểm quan tâm, đường, doanh nghiệp gắn thẻ: trích từ tệp OpenStreetMap Việt Nam của Geofabrik, cắt theo ranh giới tỉnh.',
  'Khu công nghiệp và doanh nghiệp trong khu: danh sách của Ban quản lý các khu công nghiệp, nhập từ bảng chính thức.',
]

export default function DataSourcesPage() {
  const datasets = useAsync(fetchDatasets, [])
  const [selected, setSelected] = useState<DatasetId>('pois')
  const quality = useAsync(() => fetchQuality(selected), [selected])
  const history = useAsync(() => fetchHistory(selected), [selected])

  if (datasets.loading) return <StatusPanel>Đang tải danh mục dữ liệu...</StatusPanel>
  if (datasets.error || !datasets.data) {
    return (
      <StatusPanel tone="error" action={{ label: 'Thử lại', onClick: datasets.reload }}>
        Không tải được danh mục dữ liệu: {datasets.error ?? 'không có dữ liệu'}
      </StatusPanel>
    )
  }
  const items = datasets.data
  const current = items.find((item) => item.id === selected)

  const columns: Column<DatasetItem>[] = [
    { key: 'name', header: 'Bộ dữ liệu', value: (row) => DATASET_LABELS[row.id] },
    { key: 'records', header: 'Số bản ghi', value: (row) => row.records, align: 'right', render: (row) => formatInteger(row.records) },
    { key: 'source', header: 'Nguồn', value: (row) => row.sources.join('; ') },
    { key: 'year', header: 'Năm', value: (row) => row.year },
    { key: 'updated', header: 'Cập nhật', value: (row) => row.updated, render: (row) => formatDate(row.updated) },
    { key: 'level', header: 'Mức tin cậy', value: (row) => row.confidence_level, render: (row) => (row.confidence_level ? (CONFIDENCE_LABELS[row.confidence_level] ?? row.confidence_level) : '—') },
    { key: 'coverage', header: 'Phủ địa lý', value: (row) => row.coverage, align: 'right', render: (row) => formatPercent(row.coverage) },
  ]

  return (
    <div>
      <PageHeader title="Nguồn dữ liệu" subtitle="Danh mục, chất lượng, phương pháp và giới hạn của dữ liệu" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {items.map((item) => (
          <KpiCard key={item.id} label={DATASET_LABELS[item.id]} value={formatInteger(item.records)} detail={item.status === 'ready' ? `Cập nhật ${formatDate(item.updated)}` : 'Chưa có dữ liệu'} />
        ))}
      </div>
      <div className="mt-4">
        <DataTable title="Danh mục dữ liệu" columns={columns} rows={items} rowKey={(row) => row.id} fileName="danh-muc-du-lieu.csv" onRowClick={(row) => setSelected(row.id)} pageSize={10} searchable={false} />
        <p className="mt-1 text-xs text-ink-500">Bấm một dòng để xem chi tiết và chỉ số chất lượng.</p>
      </div>
      {current && (
        <section aria-label={`Chi tiết ${DATASET_LABELS[current.id]}`} className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">{DATASET_LABELS[current.id]}</h2>
            <p className="mt-1 text-sm text-ink-600">{DATASET_NOTES[current.id]}</p>
            <ul className="mt-3 flex flex-col gap-1 text-sm">
              {current.sources.map((name, index) => (
                <li key={name}>
                  {current.source_urls[index]?.startsWith('http') ? (
                    <a href={current.source_urls[index]} target="_blank" rel="noreferrer" className="text-brand-600 underline">
                      {name}
                    </a>
                  ) : (
                    name
                  )}
                </li>
              ))}
            </ul>
            {quality.data && Object.keys(quality.data.optional_fields).length > 0 && (
              <div className="mt-3">
                <h3 className="text-sm font-medium text-ink-900">Mức điền các trường tùy chọn</h3>
                <dl className="mt-1 text-sm">
                  {Object.entries(quality.data.optional_fields).map(([field, rate]) => (
                    <div key={field} className="flex justify-between border-b border-ink-100 py-1">
                      <dt className="text-ink-600">{OPTIONAL_FIELD_LABELS[field] ?? field}</dt>
                      <dd className="tabular-nums">{formatPercent(rate)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
          <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <h2 className="text-base font-semibold text-ink-900">Chỉ số chất lượng</h2>
            {quality.loading && !quality.data ? (
              <p className="mt-2 text-sm text-ink-500">Đang tính...</p>
            ) : quality.error || !quality.data ? (
              <p className="mt-2 text-sm text-red-600">Không tính được chất lượng: {quality.error}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                {quality.data.metrics.map((metric) => {
                  const info = QUALITY_LABELS[metric.key]
                  return (
                    <li key={metric.key} className="rounded-lg bg-ink-50 px-3 py-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-ink-900">{info.label}</span>
                        <span className="text-sm font-semibold tabular-nums">{metric.value === null ? 'Không áp dụng' : formatPercent(metric.value)}</span>
                      </div>
                      <p className="text-xs text-ink-500">{info.formula}</p>
                      {metric.numerator !== null && <p className="text-xs text-ink-500">{formatInteger(metric.numerator)} / {formatInteger(metric.denominator)}</p>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card lg:col-span-2">
            <h2 className="text-base font-semibold text-ink-900">Lịch sử cập nhật</h2>
            {history.data && history.data.length > 0 ? (
              <ul className="mt-2 divide-y divide-ink-100 text-sm">
                {history.data.slice(0, 8).map((run) => (
                  <li key={run.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                    <span>{formatDate(run.started_at)} · {run.step}{run.file_name ? ` · ${run.file_name}` : ''}</span>
                    <span className={run.status === 'success' ? 'text-emerald-700' : 'text-red-600'}>{run.status === 'success' ? 'Thành công' : 'Thất bại'} · {formatInteger(run.rows_ok)} dòng</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-500">Chưa có lần nạp dữ liệu nào được ghi lại.</p>
            )}
          </div>
        </section>
      )}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section aria-label="Phương pháp" className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Phương pháp</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">
            {METHODS.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
        <section aria-label="Giới hạn" className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">Giới hạn</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">
            {LIMITATIONS.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
