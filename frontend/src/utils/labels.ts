import type { CriterionKey } from '../types/scoring'

import type { DatasetId } from '../types/platform'

export const UNIT_TYPE_LABELS: Record<string, string> = {
  commune: 'Xã',
  ward: 'Phường',
  special_zone: 'Đặc khu',
  province: 'Tỉnh',
  city: 'Thành phố',
}

export const POI_GROUP_LABELS: Record<string, string> = {
  commercial: 'Thương mại',
  healthcare: 'Y tế',
  education: 'Giáo dục',
  transportation: 'Giao thông',
  financial: 'Tài chính',
  food: 'Ăn uống',
  accommodation: 'Lưu trú',
  public_services: 'Dịch vụ công',
  religion: 'Tôn giáo',
  industrial: 'Công nghiệp',
}

export const POI_GROUP_COLORS: Record<string, string> = {
  commercial: '#ea580c',
  healthcare: '#dc2626',
  education: '#7c3aed',
  transportation: '#2563eb',
  financial: '#0d9488',
  food: '#d97706',
  accommodation: '#c026d3',
  public_services: '#16a34a',
  religion: '#a16207',
  industrial: '#57534e',
}

export const INDUSTRY_LABELS: Record<string, string> = {
  manufacturing: 'Sản xuất, chế biến',
  logistics: 'Kho vận, vận tải',
  retail: 'Bán lẻ, thương mại',
  construction: 'Xây dựng',
  real_estate: 'Bất động sản',
  food_beverage: 'Thực phẩm, đồ uống',
  it: 'Công nghệ thông tin',
  industrial_infrastructure: 'Hạ tầng khu công nghiệp',
  other_services: 'Dịch vụ khác',
  unknown: 'Chưa phân loại',
}

export const INDUSTRY_COLORS: Record<string, string> = {
  manufacturing: '#0f766e',
  logistics: '#2563eb',
  retail: '#ea580c',
  construction: '#a16207',
  real_estate: '#7c3aed',
  food_beverage: '#16a34a',
  it: '#0891b2',
  industrial_infrastructure: '#57534e',
  other_services: '#c026d3',
  unknown: '#94a3b8',
}

export const ROAD_CLASS_LABELS: Record<string, string> = {
  national: 'Quốc lộ, cao tốc',
  provincial: 'Đường tỉnh',
  inter_commune: 'Đường liên xã',
  local: 'Đường nội bộ',
  alley: 'Ngõ, hẻm',
}

export const ROAD_CLASS_COLORS: Record<string, string> = {
  national: '#b91c1c',
  provincial: '#c2410c',
  inter_commune: '#d97706',
  local: '#475569',
  alley: '#94a3b8',
}

export const LOCATION_TYPE_LABELS: Record<string, string> = {
  headquarters: 'Trụ sở',
  operating_site: 'Địa điểm hoạt động',
  unknown: 'Chưa rõ',
}

export const PRECISION_LABELS: Record<string, string> = {
  exact: 'Vị trí chính xác',
  address: 'Theo địa chỉ',
  park: 'Theo vị trí khu công nghiệp',
}

export const ORIGIN_LABELS: Record<string, string> = {
  manual: 'Danh sách chính thức',
  osm: 'OpenStreetMap',
  admin: 'Quản trị viên nhập',
}

export const DATASET_LABELS: Record<DatasetId, string> = {
  boundaries: 'Ranh giới hành chính',
  roads: 'Đường phố, ngõ hẻm',
  pois: 'Điểm quan tâm',
  population: 'Dân số xã, phường',
  companies: 'Doanh nghiệp',
}

export const DATASET_NOTES: Record<DatasetId, string> = {
  boundaries: 'Ranh giới tỉnh và 95 xã, phường theo cấu trúc hành chính 2025.',
  roads: 'Mạng lưới đường từ OpenStreetMap, chia thành năm cấp theo loại đường và số hiệu.',
  pois: 'Điểm quan tâm từ OpenStreetMap, gom thành mười nhóm; khu công nghiệp lấy từ danh sách của Ban quản lý.',
  population: 'Quy mô dân số 31/12/2024 theo Công văn 2896/BNV-CQĐP (bảng tổng hợp thứ cấp); lưới WorldPop giữ làm số ước tính tham chiếu.',
  companies: 'Dự án trong các khu công nghiệp theo danh sách chính thức, kèm doanh nghiệp gắn thẻ trên OpenStreetMap.',
}

export const QUALITY_LABELS: Record<string, { label: string; formula: string }> = {
  completeness: { label: 'Đầy đủ', formula: 'Số bản ghi có đủ các trường bắt buộc / tổng số bản ghi' },
  coordinate_validity: { label: 'Tọa độ hợp lệ', formula: 'Số bản ghi có hình học hợp lệ và nằm trong giới hạn Việt Nam / tổng số bản ghi' },
  geographic_coverage: { label: 'Phủ địa lý', formula: 'Số bản ghi nằm trong ranh giới tỉnh Đồng Nai / tổng số bản ghi' },
  duplicate_rate: { label: 'Trùng lặp', formula: 'Số bản ghi trùng tên và cách nhau dưới 50 m / tổng số bản ghi' },
  verification_rate: { label: 'Đã kiểm chứng', formula: 'Số bản ghi quản trị viên đã xác nhận / tổng số bản ghi' },
}

export const OPTIONAL_FIELD_LABELS: Record<string, string> = {
  name: 'Tên đường',
  ref: 'Số hiệu',
  commune_code: 'Mã xã, phường',
  address: 'Địa chỉ',
  tax_code: 'Mã số thuế',
  industry: 'Mô tả ngành',
}

export const CONFIDENCE_LABELS: Record<string, string> = {
  A: 'A · Chính thức',
  B: 'B · Cơ quan công bố, tổng hợp',
  C: 'C · Ước tính',
  D: 'D · Giả định',
}

export const CRITERION_LABELS: Record<CriterionKey, string> = {
  allocated_gap: 'Thiếu hụt nhà ở',
  access: 'Gần khu công nghiệp',
  labour_pool: 'Nguồn lao động',
  rent: 'Giá thuê',
  competition: 'Ít cạnh tranh',
  confidence: 'Độ đầy đủ dữ liệu',
}

export const CRITERION_SHORT: Record<CriterionKey, string> = {
  allocated_gap: 'Thiếu hụt',
  access: 'Gần KCN',
  labour_pool: 'Lao động',
  rent: 'Giá thuê',
  competition: 'Ít cạnh tranh',
  confidence: 'Dữ liệu',
}

export const CRITERION_STRENGTHS: Record<CriterionKey, string> = {
  allocated_gap: 'thiếu hụt nhà ở lớn',
  access: 'gần nhiều khu công nghiệp',
  labour_pool: 'dân số đông',
  rent: 'giá thuê tham chiếu cao',
  competition: 'ít dự án cạnh tranh',
  confidence: 'dữ liệu đầy đủ',
}

export const CRITERION_ORDER: CriterionKey[] = ['allocated_gap', 'access', 'labour_pool', 'rent', 'competition', 'confidence']

export const ASSUMPTION_LABELS: Record<string, { label: string; unit: string }> = {
  r: { label: 'Tỷ lệ công nhân cần thuê nhà', unit: '' },
  T: { label: 'Khoảng cách đi làm tối đa', unit: 'km' },
  k: { label: 'Hệ số đường vòng', unit: '×' },
  persons_per_unit: { label: 'Số người mỗi căn', unit: 'người' },
}

export const HOUSING_STATUS_LABELS: Record<string, string> = {
  operating: 'Đang vận hành',
  under_construction: 'Đang xây dựng',
  planned: 'Quy hoạch',
}
