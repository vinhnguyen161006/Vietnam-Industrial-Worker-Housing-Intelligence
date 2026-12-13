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
