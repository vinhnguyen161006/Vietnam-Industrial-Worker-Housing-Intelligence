import { API_BASE, expect, test } from './helpers'

const PAGES: [string, string, string[]][] = [
  ['/analytics/population', 'Phân bố và tập trung dân số', ['Phân phối dân số', 'Mật độ theo loại đơn vị', 'Dân số và diện tích', 'Quy mô dân số theo xã, phường', 'Đường cong Lorenz', 'Pareto dân số']],
  ['/analytics/poi', 'Phân bố điểm quan tâm', ['Cơ cấu nhóm điểm quan tâm', 'Số điểm theo nhóm', 'Dân số và số điểm quan tâm', 'Mười xã, phường ít điểm nhất trên 1.000 dân', 'Đường cong Lorenz']],
  ['/analytics/business', 'Phân bố doanh nghiệp', ['Quy mô ngành', 'Doanh nghiệp theo loại địa điểm', 'Pareto doanh nghiệp theo xã, phường', 'Đường cong Lorenz', 'Dân số và số doanh nghiệp']],
]

for (const [path, section, charts] of PAGES) {
  test(`the deep dive on ${path} adds its charts below the existing content`, async ({ page }) => {
    await page.goto(path)
    const region = page.getByRole('region', { name: section })
    await expect(region).toBeVisible()
    for (const title of charts) await expect(region.getByRole('region', { name: title, exact: true }).getByRole('img').first()).toBeVisible()
  })
}

test('the compare page adds a radar and a heatmap', async ({ page }) => {
  const response = await page.request.get(`${API_BASE}/communes?page_size=2`)
  const codes = ((await response.json()).items as { commune_code: string }[]).map((item) => item.commune_code)
  await page.goto(`/compare?communes=${codes.join(',')}`)
  await expect(page.getByRole('region', { name: 'Hồ sơ chỉ tiêu' }).getByRole('img')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Heatmap chỉ tiêu theo xã, phường' }).getByRole('img')).toBeVisible()
})

test('the dashboard adds a treemap and a rose chart', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page.getByRole('region', { name: 'Điểm quan tâm theo nhóm' }).getByRole('img')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Số doanh nghiệp theo ngành' }).getByRole('img')).toBeVisible()
})
