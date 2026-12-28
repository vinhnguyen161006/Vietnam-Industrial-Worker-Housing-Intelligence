import { useState } from 'react'

import PageHeader from '../components/common/PageHeader'
import StatusPanel from '../components/common/StatusPanel'
import DataTable, { type Column } from '../components/tables/DataTable'
import { useAsync } from '../hooks/useAsync'
import { fetchDatasets } from '../services/platformService'
import type { DatasetId, DatasetItem } from '../types/platform'
import { formatInteger } from '../utils/format'
import { DATASET_LABELS } from '../utils/labels'

const METHODS: Record<DatasetId, string[]> = {
  boundaries: [
    'Ranh giới 95 xã, phường theo cấu trúc hành chính 2025 (phiên bản 2025-07-01), từ bộ dữ liệu ranh giới hành chính giấy phép MIT, ghim theo một phiên bản cố định.',
    'Thay đổi hành chính sau ngày 01/07/2025 chưa được áp dụng.',
  ],
  population: [
    'Dân số 95 xã, phường theo Công văn 2896/BNV-CQĐP của Bộ Nội vụ (mốc 31/12/2024, gồm thường trú và tạm trú), qua bảng tổng hợp thứ cấp; tổng 4.491.408 khớp Nghị quyết 202/2025/QH15.',
    'Mật độ là dân số chia diện tích theo ranh giới bản đồ nên kèm dấu ≈. WorldPop R2025A dùng để đối chiếu và để phân bổ dân số vào lưới 250 m (thí điểm phường Trấn Biên).',
  ],
  roads: ['Trích từ tệp OpenStreetMap Việt Nam của Geofabrik, cắt theo ranh giới tỉnh, chia thành 5 cấp đường.', 'Mức đầy đủ khác nhau giữa các khu vực.', 'Vùng đi được tính trên mạng đường này với tốc độ giả định của nhóm. Ngoài tỉnh chỉ có đường chính nên vùng sát ranh giới nhỏ hơn thực tế.'],
  pois: ['Điểm quan tâm từ OpenStreetMap (tệp Geofabrik) và điểm địa danh WeMap, cắt theo ranh giới tỉnh.', 'Mức đầy đủ khác nhau giữa các khu vực.', 'Xã, phường có dưới 100 điểm quan tâm không được xếp hạng khoảng trống thị trường.'],
  companies: [
    'Doanh nghiệp trong khu công nghiệp: danh sách dự án của Ban Quản lý các Khu công nghiệp Đồng Nai, nhập từ bảng chính thức; thêm doanh nghiệp gắn thẻ trên OpenStreetMap.',
    'Danh sách chính thức không có địa chỉ và mã số thuế; phần lớn điểm đặt tại vị trí khu công nghiệp.',
    'Ngành được phân loại theo từ khóa trong mô tả dự án, có thể chưa chính xác.',
    'Chưa phải toàn bộ doanh nghiệp của Đồng Nai, khoảng 6% số đang hoạt động. Xã, phường không có số liệu không có nghĩa là không có doanh nghiệp.',
  ],
  parks: [
    'Danh sách, diện tích và tỷ lệ lấp đầy: trang Các KCN của Ban Quản lý các Khu công nghiệp Đồng Nai (dnieza.dongnai.gov.vn), nhập tay.',
    'Tọa độ: vùng khu công nghiệp trên OpenStreetMap khớp tên; một số khu lấy theo điểm địa danh WeMap nên vị trí gần đúng.',
    'Khu công nghiệp của Bình Phước cũ lấy từ OpenStreetMap; diện tích tính từ vùng trên bản đồ (≈), tỷ lệ lấp đầy lấy theo trung bình tỉnh.',
    'Một số khu trong danh sách chính thức chưa tìm được tọa độ nên chưa hiển thị (Ông Kèo, Thạnh Phú, Agtex Long Bình, Tân Phú, Suối Tre).',
  ],
  housing: [
    'Dự án nhà ở xã hội: số căn và tình trạng từ TraCuuNOXH (tổng hợp danh mục của Sở Xây dựng Đồng Nai) và báo chí; vị trí đặt tại điểm giữa xã, phường nên gần đúng.',
    'Giá thuê tham chiếu: khung giá nhà ở xã hội theo Quyết định 68/2024/QĐ-UBND của UBND tỉnh Đồng Nai, quy đổi cho căn 30 m² mỗi tháng.',
    'Lao động khu công nghiệp ≈1.200.000 (Báo Nhân Dân, 27/01/2026). Bài báo tính 43 khu đang hoạt động, dữ liệu có 37 khu, nên số chia cho từng khu có thể cao hơn thực tế.',
    'Lao động từng khu: chia tổng trên theo diện tích × tỷ lệ lấp đầy của mỗi khu, là số ước tính.',
    'Nhu cầu thuê = lao động × tỷ lệ lao động ngoại tỉnh (0,5, cận dưới theo Báo Nhân Dân, 10/02/2023) × tỷ lệ cần thuê nhà (0,6, giả định của nhóm).',
    'Chỗ ở hiện có = số căn của các dự án × 2,5 người mỗi căn (giả định). Thiếu chỗ ở = nhu cầu − chỗ ở hiện có, phân bổ cho các xã, phường theo khoảng cách tới khu công nghiệp.',
    'Khoảng cách đi làm tối đa 30 km là giả định của nhóm; hệ số đường vòng 1,489 đo từ tuyến đường WeMap. Các giả định đổi được ở trang Chấm điểm vị trí; mọi số nhu cầu và thiếu hụt đều là ước tính.',
  ],
}

const ANALYSIS_NOTES: { title: string; items: string[] }[] = [
  {
    title: 'Khoảng trống thị trường và gợi ý địa điểm',
    items: [
      'Điểm sàng lọc sơ bộ, không phải dự báo doanh thu hay thẩm định đầu tư. Cần khảo sát thực địa trước khi quyết định.',
      'Trọng số mặc định 40% khách, 30% tiếp cận, 30% ít cạnh tranh là lựa chọn của nhóm.',
      'Khách chính đo bằng mật độ dân số, hoặc số doanh nghiệp, điểm giáo dục, điểm giao thông trên km².',
      'Xã, phường có dưới 100 điểm quan tâm hoặc thiếu dân số không được xếp hạng, vì không thể kết luận là ít cạnh tranh. Nơi chưa ghi nhận điểm cùng loại cần kiểm tra thực địa.',
      '“Trong top 5” là số lần nằm trong 5 hạng đầu khi lần lượt tăng, giảm mỗi trọng số 20% (7 kịch bản).',
      'Kiểm chứng: chuỗi đang xét không tính vào cạnh tranh, các điểm cách nhau dưới 100 m tính là một cửa hàng. Bản đồ đầy đủ hơn ở nơi đông dân nên hai mốc dân số có lợi thế sẵn. Nhóm nhà thuốc (Long Châu, An Khang, Pharmacity) có mẫu nhỏ, chỉ để tham khảo. Mô hình không dự đoán nơi chuỗi sẽ mở.',
      'Gợi ý địa điểm chỉ so các điểm trong cùng xã, phường và bỏ qua doanh nghiệp chỉ có vị trí theo khu công nghiệp.',
    ],
  },
  {
    title: 'Vùng đệm, vùng đi được và chỉ đường',
    items: [
      'Dân số trong vùng (≈) chia theo tỷ lệ diện tích, giả định dân ở đều trong xã, phường. Bán kính tính theo đường thẳng.',
      'Tốc độ là giả định của nhóm: đi bộ 4,5 km/h; xe máy 10 đến 40 km/h tùy cấp đường. Đoạn từ vị trí tới đường gần nhất tính theo tốc độ đi bộ. Chưa tính kẹt xe và đèn đỏ.',
      'Tuyến nhanh nhất trên mạng đường OpenStreetMap: đủ các đường trong tỉnh, chỉ đường chính ở vùng quanh tỉnh. Đoạn từ vị trí ra đường gần nhất vẽ nét chấm, tính đi bộ theo đường thẳng. Kiểm tra biển cấm thực tế trước khi đi.',
    ],
  },
  {
    title: 'Lưới 250 m',
    items: ['Dân số mỗi ô (≈) phân bổ từ WorldPop theo tổng dân số chính thức của phường, không phải số điều tra. Ô dưới 10 dân không xếp hạng.'],
  },
]

export default function DataSourcesPage() {
  const datasets = useAsync(fetchDatasets, [])
  const [selected, setSelected] = useState<DatasetId>('pois')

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
  ]

  return (
    <div>
      <PageHeader title="Nguồn dữ liệu" />
      <DataTable title="Danh mục dữ liệu" columns={columns} rows={items} rowKey={(row) => row.id} fileName="danh-muc-du-lieu.csv" onRowClick={(row) => setSelected(row.id)} pageSize={10} searchable={false} />
      {current && (
        <section aria-label={`Chi tiết ${DATASET_LABELS[current.id]}`} className="mt-4 rounded-xl border border-ink-100 bg-white p-4 shadow-card">
          <h2 className="card-head mb-3 text-base font-semibold text-ink-900">{DATASET_LABELS[current.id]}</h2>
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
      <section aria-label="Cách tính và giới hạn" className="mt-4 rounded-xl border border-ink-100 bg-white p-4 text-sm shadow-card">
        <h2 className="card-head mb-3 text-base font-semibold text-ink-900">Cách tính và giới hạn</h2>
        {ANALYSIS_NOTES.map((group) => (
          <div key={group.title} className="mt-3">
            <h3 className="font-medium text-ink-800">{group.title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-700">
              {group.items.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}
