import { useState } from 'react'

import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import DataTable, { type Column } from '../components/tables/DataTable'
import { useAsync } from '../hooks/useAsync'
import { fetchDatasets, fetchHistory } from '../services/platformService'
import type { DatasetId, DatasetItem } from '../types/platform'
import { formatDate, formatInteger } from '../utils/format'
import { DATASET_LABELS } from '../utils/labels'

const METHODS: Record<DatasetId, string[]> = {
  boundaries: [
    'Ranh giới 95 xã, phường theo cấu trúc hành chính 2025 (phiên bản 2025-07-01), từ bộ dữ liệu ranh giới hành chính giấy phép MIT, ghim theo một phiên bản cố định.',
    'Thay đổi hành chính sau ngày 01/07/2025 chưa được áp dụng.',
  ],
  population: [
    'Dân số 95 xã, phường theo Công văn 2896/BNV-CQĐP của Bộ Nội vụ (mốc 31/12/2024, gồm thường trú và tạm trú), qua bảng tổng hợp thứ cấp; tổng 4.491.408 khớp Nghị quyết 202/2025/QH15.',
    'Mật độ là dân số chia diện tích theo ranh giới bản đồ nên kèm dấu ≈. WorldPop R2025A chỉ dùng để đối chiếu.',
  ],
  roads: ['Trích từ tệp OpenStreetMap Việt Nam của Geofabrik, cắt theo ranh giới tỉnh, chia thành 5 cấp đường.', 'Mức đầy đủ khác nhau giữa các khu vực.'],
  pois: ['Điểm quan tâm từ OpenStreetMap (tệp Geofabrik) và điểm địa danh WeMap, cắt theo ranh giới tỉnh.', 'Mức đầy đủ khác nhau giữa các khu vực.'],
  companies: [
    'Doanh nghiệp trong khu công nghiệp: danh sách dự án của Ban Quản lý các Khu công nghiệp Đồng Nai, nhập từ bảng chính thức; thêm doanh nghiệp gắn thẻ trên OpenStreetMap.',
    'Danh sách chính thức không có địa chỉ và mã số thuế; phần lớn điểm đặt tại vị trí khu công nghiệp.',
    'Ngành được phân loại theo từ khóa trong mô tả dự án, có thể chưa chính xác.',
  ],
  parks: [
    'Danh sách, diện tích và tỷ lệ lấp đầy: trang Các KCN của Ban Quản lý các Khu công nghiệp Đồng Nai (dnieza.dongnai.gov.vn), nhập tay; trang không ghi ngày cập nhật.',
    'Tọa độ: vùng khu công nghiệp trên OpenStreetMap khớp tên; một số khu lấy theo điểm địa danh WeMap nên vị trí gần đúng.',
    'Khu công nghiệp của Bình Phước cũ lấy từ OpenStreetMap; diện tích tính từ vùng trên bản đồ (≈), tỷ lệ lấp đầy lấy theo trung bình tỉnh.',
    'Một số khu trong danh sách chính thức chưa tìm được tọa độ nên chưa hiển thị (Ông Kèo, Thạnh Phú, Agtex Long Bình, Tân Phú, Suối Tre).',
  ],
  housing: [
    'Dự án nhà ở xã hội: số căn và tình trạng từ TraCuuNOXH (tổng hợp danh mục của Sở Xây dựng Đồng Nai) và báo chí; vị trí đặt tại điểm giữa xã, phường nên gần đúng.',
    'Giá thuê tham chiếu: khung giá nhà ở xã hội theo Quyết định 68/2024/QĐ-UBND của UBND tỉnh Đồng Nai, quy đổi cho căn 30 m² mỗi tháng.',
    'Lao động khu công nghiệp ≈730.000: số đoàn viên công đoàn tại 32 khu công nghiệp của Đồng Nai cũ (Báo Đại biểu Nhân dân, 08/09/2025). Chưa gồm khu của Bình Phước cũ nên đây là cận dưới.',
    'Lao động từng khu: chia tổng trên theo diện tích × tỷ lệ lấp đầy của mỗi khu, là số ước tính.',
    'Nhu cầu thuê = lao động × tỷ lệ lao động ngoại tỉnh (0,72, giả định lấy theo Bắc Ninh vì Đồng Nai chưa công bố) × tỷ lệ cần thuê nhà (0,6, giả định của nhóm).',
    'Chỗ ở hiện có = số căn của các dự án × 2,5 người mỗi căn (giả định). Thiếu chỗ ở = nhu cầu − chỗ ở hiện có, phân bổ cho các xã, phường theo khoảng cách tới khu công nghiệp.',
    'Các giả định đổi được ở trang Chấm điểm vị trí; mọi số nhu cầu và thiếu hụt đều là ước tính.',
  ],
}

export default function DataSourcesPage() {
  const datasets = useAsync(fetchDatasets, [])
  const [selected, setSelected] = useState<DatasetId>('pois')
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
    { key: 'name', header: 'Bộ dữ liệu', value: (row) => DATASET_LABELS[row.id], render: (row) => <span className="whitespace-nowrap font-medium">{DATASET_LABELS[row.id]}</span> },
    { key: 'sources', header: 'Nguồn', value: (row) => row.sources.join('; '), render: (row) => (row.sources.length > 3 ? `${row.sources.slice(0, 3).join('; ')} và ${row.sources.length - 3} nguồn khác` : row.sources.join('; ')) },
    { key: 'records', header: 'Bản ghi', value: (row) => row.records, align: 'right', render: (row) => formatInteger(row.records) },
    { key: 'updated', header: 'Cập nhật', value: (row) => row.updated, render: (row) => formatDate(row.updated) },
  ]

  return (
    <div>
      <PageHeader title="Nguồn dữ liệu" subtitle="Bộ dữ liệu, số bản ghi và ngày cập nhật" />
      <DataTable title="Danh mục dữ liệu" columns={columns} rows={items} rowKey={(row) => row.id} fileName="danh-muc-du-lieu.csv" onRowClick={(row) => setSelected(row.id)} pageSize={10} searchable={false} />
      <p className="mt-1 text-xs text-ink-500">Bấm một dòng để xem nguồn và chi tiết.</p>
      {current && (
        <section aria-label={`Chi tiết ${DATASET_LABELS[current.id]}`} className="mt-4 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
          <h2 className="text-base font-semibold text-ink-900">{DATASET_LABELS[current.id]}</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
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
          <div className="mt-3 divide-y divide-ink-100 border-t border-ink-100 text-sm">
            <details className="py-2">
              <summary className="cursor-pointer font-medium text-ink-800">Lịch sử nạp</summary>
              {history.data && history.data.length > 0 ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {history.data.slice(0, 8).map((run) => (
                    <li key={run.id} className="flex flex-wrap justify-between gap-2">
                      <span>{formatDate(run.started_at)} · {run.step}{run.file_name ? ` · ${run.file_name}` : ''}</span>
                      <span className={run.status === 'success' ? 'text-emerald-700' : 'text-red-600'}>{run.status === 'success' ? 'Thành công' : 'Thất bại'} · {formatInteger(run.rows_ok)} dòng</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-ink-500">Chưa có lần nạp dữ liệu nào được ghi lại.</p>
              )}
            </details>
            <details open className="py-2">
              <summary className="cursor-pointer font-medium text-ink-800">Nguồn gốc, phương pháp và giới hạn</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-700">
                {METHODS[current.id].map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </details>
          </div>
        </section>
      )}
    </div>
  )
}
