import type { APIRequestContext } from '@playwright/test'

import { API_BASE, expect, expectHeading, formatInteger, getJson, test, waitForMap } from './helpers'

interface Scored {
  rank: number
  commune_code: string
  commune_name: string
  province_code: string
  score: number
}

interface Demand {
  status: string
  total_demand: number
  total_gap: number
  parks: { name: string; demand: number }[]
  communes: { commune_code: string; allocated_gap: number }[]
}

async function score(request: APIRequestContext, body: object): Promise<Scored[]> {
  const response = await request.post(`${API_BASE}/score`, { data: body })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).items as Scored[]
}

const DEFAULT = { top_n: 20, scenario: { r: 0.6, T: 30, k: null, persons_per_unit: 2.5 } }
const VISUALS = ['Tỷ lệ đáp ứng', 'Điểm nổi bật', 'Dự án nhà ở xã hội', 'Giá thuê tham chiếu', 'Giả định của mô hình']
const KPIS = ['Lao động khu công nghiệp', 'Cần chỗ thuê', 'Đã có chỗ ở', 'Còn thiếu', 'Dự án nhà ở xã hội']

test('the housing page shows every card and chart with API figures', async ({ page, request, watch }) => {
  const demand = await getJson<Demand>(request, '/demand?r=0.6&T=30&persons_per_unit=2.5')
  await page.goto('/extension/housing')
  await expectHeading(page, 'Nhà ở công nhân · Đồng Nai')
  for (const label of KPIS) await expect(page.getByRole('region', { name: label, exact: true }).first()).toBeVisible()
  for (const title of VISUALS) await expect(page.getByRole('region', { name: title, exact: true }).first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'Cần chỗ thuê', exact: true })).toContainText(formatInteger(Math.round(demand.total_demand)))
  await expect(page.getByRole('region', { name: 'Còn thiếu', exact: true })).toContainText(formatInteger(Math.round(demand.total_gap)))
  await page.getByRole('tab', { name: 'Thiếu hụt' }).click()
  await expect(page.getByRole('region', { name: 'Xã, phường thiếu chỗ ở nhiều nhất' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Bản đồ thiếu chỗ ở' })).toBeVisible()
})

test('the scenario view recomputes demand with other assumptions', async ({ page, watch }) => {
  await page.goto('/extension/housing?view=scenario')
  await expect(page.getByRole('region', { name: 'Mặc định và kịch bản' }).getByRole('img')).toBeVisible()
  const recomputed = page.waitForRequest((req) => req.url().includes('/demand') && req.url().includes('r=0.3'))
  await page.getByLabel(/Tỷ lệ công nhân cần thuê nhà/).fill('0.3')
  await recomputed
  await expect(page.getByRole('region', { name: 'Thiếu hụt theo khu công nghiệp' })).toBeVisible()
})

test('the park chart table lists the parks with the largest demand first', async ({ page, request, watch }) => {
  const demand = await getJson<Demand>(request, '/demand?r=0.6&T=30&persons_per_unit=2.5')
  const ranked = [...demand.parks].sort((a, b) => b.demand - a.demand)
  await page.goto('/extension/housing?view=parks')
  const chart = page.getByRole('region', { name: 'Chỗ ở cho công nhân theo khu công nghiệp' })
  await chart.getByRole('button', { name: 'Xem bảng' }).click()
  const rows = chart.locator('tbody tr')
  await expect(rows).toHaveCount(Math.min(12, ranked.length))
  await expect(rows.first()).toContainText(ranked[0].name)
})

test('the housing page offers the scoring page', async ({ page, watch }) => {
  await page.goto('/extension/housing')
  await page.getByRole('link', { name: 'Chấm điểm vị trí' }).first().click()
  await expect(page).toHaveURL(/\/extension\/scoring$/)
})

test('the top three cards match the API ranking', async ({ page, request, watch }) => {
  const items = await score(request, DEFAULT)
  await page.goto('/extension/scoring')
  await expectHeading(page, 'Chấm điểm vị trí nhà ở công nhân · Đồng Nai')
  const cards = page.getByRole('region', { name: 'Xã nên ưu tiên' }).getByRole('button')
  await expect(cards).toHaveCount(3)
  for (let index = 0; index < 3; index += 1) {
    await expect(cards.nth(index)).toContainText(items[index].commune_name)
    await expect(cards.nth(index)).toContainText(String(Math.round(items[index].score)))
  }
  await page.getByRole('tab', { name: 'Kịch bản' }).click()
  await expect(page.getByTestId('weight-total')).toHaveText('100%')
})

test('a preset reorders the ranking like the API', async ({ page, request, watch }) => {
  const weights = { allocated_gap: 25, access: 15, labour_pool: 10, rent: 35, competition: 15 }
  const expected = await score(request, { ...DEFAULT, weights })
  await page.goto('/extension/scoring?view=scenario')
  await page.getByRole('button', { name: 'Ưu tiên giá thuê' }).click()
  await expect(page.getByRole('button', { name: 'Ưu tiên giá thuê' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'So sánh hạng' }).locator('li').first()).toContainText(expected[0].commune_name)
  await page.getByRole('tab', { name: 'Xếp hạng tổng hợp' }).click()
  const list = page.getByRole('region', { name: 'Xếp hạng' }).locator('li')
  await expect(list.first()).toContainText(expected[0].commune_name)
})

test('opening a commune explains its score and links to the map', async ({ page, request, watch }) => {
  const items = await score(request, DEFAULT)
  await page.goto('/extension/scoring')
  await page.getByRole('region', { name: 'Xã nên ưu tiên' }).getByRole('button').first().click()
  const detail = page.getByRole('region', { name: 'Chi tiết xã' })
  await expect(detail.getByRole('heading', { name: items[0].commune_name })).toBeVisible()
  await expect(detail.getByText(/^Điểm cao nhờ:/)).toBeVisible()
  await expect(detail.getByText(/Ổn định|Nhạy|chưa vào top/)).toBeVisible()
  await expect(detail.getByRole('link', { name: 'Xem trên bản đồ' })).toHaveAttribute('href', `/map?commune=${items[0].commune_code}`)
  await detail.getByRole('button', { name: 'Đóng' }).click()
  await expect(detail).toHaveCount(0)
})

test('the road factor is measured by default and a manual value overrides it', async ({ page, watch }) => {
  await page.goto('/extension/scoring?view=scenario')
  await page.getByText('Giả định').click()
  const auto = page.getByLabel(/Tự động: đo độ quanh co/)
  await expect(auto).toBeChecked()
  const manual = page.waitForRequest((req) => req.url().endsWith('/score') && req.postDataJSON()?.scenario?.k === 1.3)
  await auto.uncheck()
  await manual
  await expect(page.getByLabel('Hệ số đường vòng')).toHaveValue('1.3')
  await page.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(auto).toBeChecked()
})

test('changing an assumption recomputes the scores and reset restores them', async ({ page, watch }) => {
  await page.goto('/extension/scoring?view=scenario')
  await page.getByText('Giả định').click()
  const slider = page.getByLabel(/Tỷ lệ công nhân cần thuê nhà/)
  const recomputed = page.waitForRequest((req) => req.url().endsWith('/score') && req.postDataJSON()?.scenario?.r !== 0.6)
  await slider.fill('0.3')
  await recomputed
  await page.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(slider).toHaveValue('0.6')
})

test('the breakdown view explains the leading scores', async ({ page, watch }) => {
  await page.goto('/extension/scoring?view=breakdown')
  await expect(page.getByRole('region', { name: 'Thành phần điểm của 10 xã, phường dẫn đầu' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Đóng góp trung bình của từng tiêu chí' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Xã, phường điểm cao nhất' })).toBeVisible()
})

test('every ranked commune belongs to Đồng Nai', async ({ page, request, watch }) => {
  const items = await score(request, DEFAULT)
  expect(new Set(items.map((item) => item.province_code))).toEqual(new Set(['75']))
  await page.goto('/extension/scoring')
  await expect(page.getByRole('region', { name: 'Xếp hạng' }).locator('li')).toHaveCount(items.length)
})

test('the map shows the housing projects and the housing gap fill as an extension', async ({ page, request, watch }) => {
  const projects = await getJson<{ total: number }>(request, '/housing-projects?province=75')
  const demand = await getJson<Demand>(request, '/demand?r=0.6&T=30&persons_per_unit=2.5')
  await page.goto('/map')
  await waitForMap(page)
  const map = page.getByTestId('map')
  const layers = page.getByRole('region', { name: 'Lớp bản đồ' })
  await expect(map).not.toHaveAttribute('data-housing-features', /.+/)
  await layers.getByRole('checkbox', { name: 'Dự án nhà ở xã hội' }).click()
  await expect(map).toHaveAttribute('data-housing-features', String(projects.total))
  await expect(page).toHaveURL(/ext=housing/)
  await layers.getByRole('radio', { name: 'Thiếu chỗ ở công nhân (mở rộng)' }).click()
  await expect(page).toHaveURL(/mode=gap/)
  await expect(layers.getByText('Thiếu chỗ ở (người, ước tính)')).toBeVisible()
  expect(demand.communes.some((item) => item.allocated_gap > 0)).toBeTruthy()
  await layers.getByRole('button', { name: 'Đặt lại bộ lọc' }).click()
  await expect(page).not.toHaveURL(/ext=|mode=/)
})
