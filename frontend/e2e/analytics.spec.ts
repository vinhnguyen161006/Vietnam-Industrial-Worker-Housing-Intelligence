import { expect, expectHeading, getJson, test } from './helpers'

interface Demand {
  status: string
  parks: { name: string; demand: number }[]
}

interface ProvinceDemand {
  items: { province_code: string; province_name: string; total_gap: number; status: string }[]
}

const NATIONAL_VISUALS = [
  'Điểm nổi bật',
  'Diện tích khu công nghiệp',
  'Thiếu chỗ ở cho công nhân theo tỉnh',
  'Lao động khu công nghiệp và dân số',
  'Mức tập trung của thiếu hụt',
  'Điểm trung bình theo tiêu chí',
  'Mật độ dân số các xã, phường',
  'Xã, phường điểm cao nhất',
  'Phân bố điểm đầu tư · cả nước',
  'Quy mô khu công nghiệp · cả nước',
]

const KPIS = ['Dân số', 'Khu công nghiệp', 'Lao động KCN', 'Cần chỗ thuê', 'Còn thiếu', 'Điểm xã trung bình']

test('the analytics dashboard shows the KPI cards and the national visuals', async ({ page, watch }) => {
  await page.goto('/analytics')
  await expectHeading(page, 'Phân tích')
  for (const label of KPIS) await expect(page.getByRole('region', { name: label, exact: true })).toBeVisible()
  for (const title of NATIONAL_VISUALS) await expect(page.getByRole('region', { name: title })).toBeVisible()
  await expect(page.getByText('Địa phương trọng điểm')).toHaveCount(0)
})

test('the province gap table lists every province with a gap, largest first, from the API', async ({ page, request, watch }) => {
  const summary = await getJson<ProvinceDemand>(request, '/demand/provinces?r=0.6&T=30&k=1.3&persons_per_unit=2.5')
  const ranked = summary.items.filter((item) => item.total_gap > 0).sort((a, b) => b.total_gap - a.total_gap)
  await page.goto('/analytics')
  const chart = page.getByRole('region', { name: 'Thiếu chỗ ở cho công nhân theo tỉnh' })
  await chart.getByRole('button', { name: 'Xem bảng' }).click()
  const rows = chart.locator('tbody tr')
  await expect(rows).toHaveCount(ranked.length)
  await expect(rows.first()).toContainText(ranked[0].province_name)
  await chart.getByRole('button', { name: 'Xem biểu đồ' }).click()
  await expect(chart.locator('table')).toHaveCount(0)
})

test('the insights name the provinces without parks', async ({ page, request, watch }) => {
  const summary = await getJson<ProvinceDemand>(request, '/demand/provinces?r=0.6&T=30&k=1.3&persons_per_unit=2.5')
  const noParks = summary.items.filter((item) => item.status === 'no parks')
  test.skip(noParks.length === 0, 'every province has parks')
  await page.goto('/analytics')
  await expect(page.getByRole('region', { name: 'Điểm nổi bật' })).toContainText(noParks[0].province_name)
})

test('filtering a province drills every visual down and clearing restores the country', async ({ page, request, watch }) => {
  const demand = await getJson<Demand>(request, '/demand?province=31&r=0.6&T=30&k=1.3&persons_per_unit=2.5')
  const biggest = [...demand.parks].sort((a, b) => b.demand - a.demand)[0]
  await page.goto('/analytics')
  await page.getByRole('combobox', { name: 'Tỉnh, thành phố' }).selectOption('31')
  await expect(page).toHaveURL(/province=31/)
  const parks = page.getByRole('region', { name: 'Chỗ ở cho công nhân theo khu công nghiệp' })
  await expect(parks).toContainText('Hải Phòng')
  await parks.getByRole('button', { name: 'Xem bảng' }).click()
  await expect(parks.locator('tbody tr').first()).toContainText(biggest.name)
  await expect(page.getByRole('region', { name: 'Điểm nổi bật' })).toContainText('Hải Phòng')
  await expect(page.getByRole('region', { name: 'Phân bố điểm đầu tư · Hải Phòng' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Khu công nghiệp', exact: true })).toContainText(String(demand.parks.length))
  await page.getByRole('button', { name: 'Xóa lọc' }).click()
  await expect(page).not.toHaveURL(/province=/)
  await expect(parks).toHaveCount(0)
})

test('any province can be analysed from the url', async ({ page, watch }) => {
  await page.goto('/analytics?province=38')
  await expect(page.getByRole('combobox', { name: 'Tỉnh, thành phố' })).toHaveValue('38')
  await expect(page.getByRole('region', { name: 'Chỗ ở cho công nhân theo khu công nghiệp' })).toContainText('Thanh Hoá')
  await expect(page.getByRole('region', { name: 'Xã, phường điểm cao nhất' })).toContainText('Thanh Hoá')
})

test('a commune in the top table opens on the map', async ({ page, request, watch }) => {
  const response = await request.post('http://localhost:8010/api/v1/score', { data: { top_n: 1 } })
  const top = (await response.json()).items[0]
  await page.goto('/analytics')
  await page.getByRole('region', { name: 'Xã, phường điểm cao nhất' }).getByRole('link', { name: top.commune_name }).first().click()
  await expect(page).toHaveURL(new RegExp(`commune=${top.commune_code}`))
})
