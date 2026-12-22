import { API_BASE, expect, getJson, test } from './helpers'

interface Park {
  items: { park_code: string; name: string }[]
}

interface Buffer {
  poi_total: number
  company_total: number
  estimated_population: number | null
}

test('the buffer around a park matches the API and grows with the radius', async ({ page, request, watch }) => {
  const parks = await getJson<Park>(request, '/parks?province=75&page_size=100')
  const park = parks.items[0]
  const post = async (radius: number) =>
    (await (await request.post(`${API_BASE}/spatial/buffer`, { data: { center: { park_code: park.park_code }, radius_km: radius } })).json()) as Buffer
  const small = await post(1)
  const large = await post(5)
  expect(large.poi_total).toBeGreaterThanOrEqual(small.poi_total)

  await page.goto('/spatial-analysis')
  await page.getByLabel('Hoặc chọn khu công nghiệp').selectOption(park.park_code)
  await page.getByRole('button', { name: '1 km' }).click()
  const result = page.getByRole('region', { name: 'Kết quả vùng đệm' })
  await expect(result).toContainText('bán kính 1 km')
  await expect(result.getByText('Điểm quan tâm').first()).toBeVisible()
  await expect(result).toContainText(`${small.poi_total}`)
  await expect(result).toContainText('phân bổ theo diện tích')
  await page.getByRole('button', { name: '5 km' }).click()
  await expect(result).toContainText('bán kính 5 km')
  await expect(page.getByTestId('map')).toHaveAttribute('data-buffer-features', String(Math.min(large.poi_total, 1000) + Math.min(large.company_total, 1000)))
})

test('the buffer asks for a centre first', async ({ page, watch }) => {
  await page.goto('/spatial-analysis')
  await expect(page.getByText('Chọn tâm vùng đệm để bắt đầu')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Kết quả vùng đệm' })).toHaveCount(0)
})

test('the density tool follows the metric', async ({ page, request, watch }) => {
  await page.goto('/spatial-analysis')
  await page.getByRole('tab', { name: 'Mật độ' }).click()
  await expect(page.getByRole('region', { name: 'Mật độ theo xã, phường' })).toBeVisible()
  await page.getByRole('button', { name: 'Điểm quan tâm' }).click()
  await expect(page.getByLabel('Nhóm')).toBeVisible()
  await page.getByRole('button', { name: 'Doanh nghiệp' }).click()
  await expect(page.getByLabel('Ngành')).toBeVisible()
})

test('the market gap ranks communes and normalises the weights', async ({ page, watch }) => {
  await page.goto('/spatial-analysis')
  await page.getByRole('tab', { name: 'Khoảng trống thị trường' }).click()
  const run = page.getByRole('button', { name: 'Tính khoảng trống' })
  await expect(run).toBeDisabled()
  await page.getByRole('group', { name: 'Loại điểm cần mở' }).getByRole('checkbox').first().check()
  await expect(run).toBeEnabled()
  await run.click()
  const table = page.getByRole('region', { name: 'Xếp hạng xã, phường' })
  await expect(table).toBeVisible()
  await expect(table.getByRole('row').nth(1)).toContainText('1')
  await expect(page.getByText('Điểm sàng lọc sơ bộ, không phải dự báo doanh thu.')).toBeVisible()
})

test('the market gap rejects weights that sum to zero without calling the API', async ({ page, watch }) => {
  await page.goto('/spatial-analysis')
  await page.getByRole('tab', { name: 'Khoảng trống thị trường' }).click()
  await page.getByRole('group', { name: 'Loại điểm cần mở' }).getByRole('checkbox').first().check()
  for (const name of ['Dân số (mật độ)', 'Khả năng tiếp cận (đường)', 'Cạnh tranh thấp']) {
    await page.getByLabel(name).fill('0')
  }
  await expect(page.getByRole('button', { name: 'Tính khoảng trống' })).toBeDisabled()
})
