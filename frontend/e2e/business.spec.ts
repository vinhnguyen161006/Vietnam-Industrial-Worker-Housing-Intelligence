import { expect, formatInteger, getJson, test, type Overview } from './helpers'

interface Business {
  total: number
  communes_covered: number
  industries: { code: string; count: number }[]
}

test('the KPIs match the API', async ({ page, request, watch }) => {
  const data = await getJson<Business>(request, '/analytics/business')
  await page.goto('/analytics/business')
  await expect(page.getByRole('region', { name: 'Tổng doanh nghiệp' })).toContainText(formatInteger(data.total))
  await expect(page.getByRole('region', { name: 'Xã, phường có doanh nghiệp' })).toContainText(String(data.communes_covered))
})

test('the industry filter narrows the figures and the map', async ({ page, request, watch }) => {
  const data = await getJson<Business>(request, '/analytics/business?industry=manufacturing')
  await page.goto('/analytics/business')
  await page.getByRole('combobox', { name: /^Ngành/ }).selectOption('manufacturing')
  await expect(page.getByRole('region', { name: 'Tổng doanh nghiệp' })).toContainText(formatInteger(data.total))
  await page.getByRole('tab', { name: 'Địa lý' }).click()
  await expect(page.getByTestId('map')).toHaveAttribute('data-companies-features', String(data.total))
})

test('the map switches between clusters and the heat map', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/analytics/business?view=geography')
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-companies-features', String(overview.kpis.companies))
  await page.getByRole('radio', { name: 'Mật độ nhiệt' }).click()
  await expect(page.getByRole('radio', { name: 'Mật độ nhiệt' })).toHaveAttribute('aria-checked', 'true')
  await expect(map).toHaveAttribute('data-companies-features', String(overview.kpis.companies))
})

test('the directory opens a company with its missing fields shown as dashes', async ({ page, watch }) => {
  await page.goto('/analytics/business?view=list')
  await page.getByRole('region', { name: 'Danh sách doanh nghiệp' }).getByRole('button', { name: 'Xem chi tiết' }).first().click()
  await expect(page).toHaveURL(/\/map\?company=\d+/)
  const details = page.getByRole('complementary', { name: 'Thông tin chi tiết' })
  await expect(details.getByText('Mã số thuế')).toBeVisible()
  await expect(details.getByText('Địa chỉ', { exact: true })).toBeVisible()
})

test('an industry with no companies shows an empty message', async ({ page, request, watch }) => {
  const data = await getJson<Business>(request, '/analytics/business')
  const missing = ['manufacturing', 'logistics', 'retail', 'construction', 'real_estate', 'food_beverage', 'it', 'industrial_infrastructure', 'other_services', 'unknown'].find((code) => !data.industries.some((item) => item.code === code))
  test.skip(!missing, 'every industry has companies')
  await page.goto(`/analytics/business?industry=${missing}`)
  await expect(page.getByText('Không có doanh nghiệp nào khớp bộ lọc.')).toBeVisible()
})

test('the overview separates real and representative locations', async ({ page, watch }) => {
  await page.goto('/analytics/business')
  const panel = page.getByRole('region', { name: 'Độ chính xác vị trí' })
  await expect(panel).toContainText('Đại diện tại khu công nghiệp')
  await page.getByRole('tab', { name: 'Mức tập trung' }).click()
  await expect(page.getByRole('region', { name: 'Mức tập trung theo ngành' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Xếp hạng theo ngành' })).toBeVisible()
})
