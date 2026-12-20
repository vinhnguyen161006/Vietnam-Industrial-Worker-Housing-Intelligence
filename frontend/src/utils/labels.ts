import type { CriterionKey } from '../types/scoring'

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

export const UNIT_TYPE_LABELS: Record<string, string> = {
  commune: 'Xã',
  ward: 'Phường',
  special_zone: 'Đặc khu',
  province: 'Tỉnh',
  city: 'Thành phố',
}

export const POI_CATEGORIES = ['education', 'health', 'finance', 'food', 'shopping', 'accommodation', 'public', 'religion', 'transport', 'leisure'] as const

export const POI_CATEGORY_LABELS: Record<string, string> = {
  education: 'Giáo dục',
  health: 'Y tế',
  finance: 'Tài chính',
  food: 'Ăn uống',
  shopping: 'Mua sắm',
  accommodation: 'Lưu trú',
  public: 'Cơ quan công',
  religion: 'Tôn giáo',
  transport: 'Giao thông',
  leisure: 'Giải trí',
}

export const POI_CATEGORY_COLORS: Record<string, string> = {
  education: '#2563eb',
  health: '#dc2626',
  finance: '#0d9488',
  food: '#ea580c',
  shopping: '#c026d3',
  accommodation: '#7c3aed',
  public: '#475569',
  religion: '#a16207',
  transport: '#0891b2',
  leisure: '#16a34a',
}

export const ROAD_CLASS_LABELS: Record<string, string> = {
  major: 'Đường chính',
  secondary: 'Đường cấp hai',
  street: 'Đường phố',
  alley: 'Ngõ, hẻm',
}

export const ROAD_CLASS_ORDER = ['major', 'secondary', 'street', 'alley'] as const

export const PRECISION_LABELS: Record<string, string> = {
  exact: 'Vị trí chính xác',
  address: 'Theo địa chỉ',
  park: 'Theo khu công nghiệp',
}
