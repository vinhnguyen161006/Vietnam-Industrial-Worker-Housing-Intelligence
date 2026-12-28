export interface ChecklistGroup {
  title: string
  items: { id: string; text: string }[]
}

export const SITE_CHECKLIST: ChecklistGroup[] = [
  {
    title: 'Pháp lý và quy hoạch',
    items: [
      { id: 'legal-owner', text: 'Người cho thuê có giấy tờ chứng minh quyền sở hữu hoặc quyền cho thuê lại' },
      { id: 'legal-use', text: 'Mục đích sử dụng đất và công năng nhà cho phép kinh doanh ngành dự kiến' },
      { id: 'legal-planning', text: 'Đã hỏi địa phương về quy hoạch, mở đường và giải tỏa tại vị trí này' },
      { id: 'legal-fire', text: 'Đã rõ yêu cầu phòng cháy chữa cháy và ai chịu chi phí' },
    ],
  },
  {
    title: 'Mặt bằng',
    items: [
      { id: 'space-size', text: 'Đã đo diện tích sử dụng, mặt tiền và chiều cao thực tế' },
      { id: 'space-utilities', text: 'Điện, nước, thoát nước và internet đủ cho hoạt động dự kiến' },
      { id: 'space-flood', text: 'Đã hỏi hàng xóm về ngập nước khi mưa lớn' },
      { id: 'space-sign', text: 'Biển hiệu nhìn thấy được từ cả hai chiều đường' },
    ],
  },
  {
    title: 'Giao thông và chỗ đỗ',
    items: [
      { id: 'access-turn', text: 'Khách rẽ vào được từ cả hai chiều, không bị dải phân cách chặn' },
      { id: 'access-parking', text: 'Có chỗ đỗ xe máy và ô tô vào giờ đông' },
      { id: 'access-delivery', text: 'Xe giao hàng vào được, không vướng giờ cấm tải' },
      { id: 'access-road', text: 'Đường thực tế đúng với bản đồ, không có công trình đang chặn' },
    ],
  },
  {
    title: 'Khách và đối thủ',
    items: [
      { id: 'market-weekday', text: 'Đã đếm người qua lại vào giờ cao điểm ngày thường' },
      { id: 'market-weekend', text: 'Đã đếm người qua lại vào cuối tuần' },
      { id: 'market-rivals', text: 'Đã đi bộ quanh khu vực và ghi các đối thủ chưa có trên bản đồ' },
      { id: 'market-prices', text: 'Đã ghi giá bán và mức đông khách của đối thủ gần nhất' },
    ],
  },
  {
    title: 'Chi phí và hợp đồng',
    items: [
      { id: 'cost-rent', text: 'Đã so giá thuê với ít nhất hai mặt bằng tương tự gần đó' },
      { id: 'cost-increase', text: 'Hợp đồng ghi rõ thời hạn, mức tăng giá và tiền cọc' },
      { id: 'cost-exit', text: 'Hợp đồng ghi rõ điều kiện chấm dứt sớm và hoàn trả mặt bằng' },
      { id: 'cost-fitout', text: 'Đã có báo giá sửa chữa, lắp đặt trước khi ký' },
    ],
  },
]

export const CHECKLIST_TOTAL = SITE_CHECKLIST.reduce((total, group) => total + group.items.length, 0)

export interface ChecklistState {
  done: string[]
  notes: string
}

const EMPTY: ChecklistState = { done: [], notes: '' }
const storageKey = (site: string) => `site-checklist:${site}`

export function readChecklist(site: string): ChecklistState {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(site)) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return EMPTY
    const { done, notes } = stored as Partial<ChecklistState>
    return { done: Array.isArray(done) ? done.filter((id) => typeof id === 'string') : [], notes: typeof notes === 'string' ? notes : '' }
  } catch {
    return EMPTY
  }
}

export function writeChecklist(site: string, state: ChecklistState): boolean {
  try {
    if (state.done.length === 0 && state.notes === '') localStorage.removeItem(storageKey(site))
    else localStorage.setItem(storageKey(site), JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
