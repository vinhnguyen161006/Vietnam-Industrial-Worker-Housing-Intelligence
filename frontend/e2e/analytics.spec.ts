import { API_BASE, expect, expectHeading, formatInteger, getJson, test } from './helpers'

interface Demand {
  status: string
  parks: { name: string; demand: number }[]
}

interface Summary {
  poi_counts: Record<string, number>
  poi_total: number
  companies: number
  communes: number
}

const VISUALS = [
  'Điểm nổi bật',
  'Chỗ ở cho công nhân theo khu công nghiệp',
  'Xã, phường thiếu chỗ ở nhiều nhất',
  'Vì sao các xã dẫn đầu có điểm cao',
  'Điểm quan tâm theo nhóm',
  'Chiều dài đường theo loại',
  'Mật độ dân số các xã, phường',
  'Xã, phường điểm cao nhất',
  'Phân bố điểm đầu tư',
  'Quy mô khu công nghiệp',
]

const KPIS = ['Dân số', 'Công ty', 'Điểm quan tâm', 'Khu công nghiệp', 'Lao động KCN', 'Cần chỗ thuê', 'Còn thiếu', 'Điểm xã trung bình']

test('the analytics page shows the KPI cards and every visual for Đồng Nai', async ({ page, watch }) => {
  await page.goto('/analytics')
  await expectHeading(page, 'Phân tích · Đồng Nai')
  for (const label of KPIS) await expect(page.getByRole('region', { name: label, exact: true })).toBeVisible()
  for (const title of VISUALS) await expect(page.getByRole('region', { name: title, exact: true })).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveCount(0)
})

test('the KPI cards carry the figures served by the API', async ({ page, request, watch }) => {
  const summary = await getJson<Summary>(request, '/market/summary')
  await page.goto('/analytics')
  await expect(page.getByRole('region', { name: 'Công ty', exact: true })).toContainText(formatInteger(summary.companies))
  await expect(page.getByRole('region', { name: 'Điểm quan tâm', exact: true })).toContainText(formatInteger(summary.poi_total))
})

test('the park table lists the parks with the largest demand first, from the API', async ({ page, request, watch }) => {
  const demand = await getJson<Demand>(request, '/demand?r=0.6&T=30&persons_per_unit=2.5')
  const ranked = [...demand.parks].sort((a, b) => b.demand - a.demand)
  await page.goto('/analytics')
  const chart = page.getByRole('region', { name: 'Chỗ ở cho công nhân theo khu công nghiệp' })
  await chart.getByRole('button', { name: 'Xem bảng' }).click()
  const rows = chart.locator('tbody tr')
  await expect(rows).toHaveCount(Math.min(12, ranked.length))
  await expect(rows.first()).toContainText(ranked[0].name)
  await chart.getByRole('button', { name: 'Xem biểu đồ' }).click()
  await expect(chart.locator('table')).toHaveCount(0)
})

test('the point of interest table adds up to the API total', async ({ page, request, watch }) => {
  const summary = await getJson<Summary>(request, '/market/summary')
  await page.goto('/analytics')
  const chart = page.getByRole('region', { name: 'Điểm quan tâm theo nhóm' })
  await chart.getByRole('button', { name: 'Xem bảng' }).click()
  const counts = (await chart.locator('tbody tr td:nth-child(2)').allInnerTexts()).map((text) => Number(text.replace(/\./g, '')))
  expect(counts.reduce((total, value) => total + value, 0)).toBe(summary.poi_total)
})

test('the insights name the best scored commune', async ({ page, request, watch }) => {
  const response = await request.post(`${API_BASE}/score`, { data: { top_n: 1 } })
  const top = (await response.json()).items[0]
  await page.goto('/analytics')
  await expect(page.getByRole('region', { name: 'Điểm nổi bật' })).toContainText(top.commune_name)
})

test('a commune in the top table opens on the map', async ({ page, request, watch }) => {
  const response = await request.post(`${API_BASE}/score`, { data: { top_n: 1 } })
  const top = (await response.json()).items[0]
  await page.goto('/analytics')
  await page.getByRole('region', { name: 'Xã, phường điểm cao nhất' }).getByRole('link', { name: top.commune_name }).first().click()
  await expect(page).toHaveURL(new RegExp(`commune=${top.commune_code}`))
})
