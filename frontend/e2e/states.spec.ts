import { expect, SERVICE_DOWN, test } from './helpers'

test('the dashboard shows an error state and recovers on retry', async ({ page, watch }) => {
  watch.allowed.push(/\/api\/v1\//)
  await page.route('**/analytics/overview', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: SERVICE_DOWN }))
  await page.goto('/dashboard')
  await expect(page.getByText(/Không tải được tổng quan/)).toBeVisible()
  await page.unroute('**/analytics/overview')
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tổng quan thị trường Đồng Nai')
})

test('the data sources page shows an error state when the catalog fails', async ({ page, watch }) => {
  watch.allowed.push(/\/api\/v1\//)
  await page.route('**/api/v1/datasets', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: SERVICE_DOWN }))
  await page.goto('/data-sources')
  await expect(page.getByText(/Không tải được danh mục dữ liệu/)).toBeVisible()
})

test('the search shows an error line when the service fails', async ({ page, watch }) => {
  watch.allowed.push(/\/api\/v1\/search/)
  await page.route('**/api/v1/search**', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: SERVICE_DOWN }))
  await page.goto('/dashboard')
  await page.getByRole('combobox', { name: 'Tìm kiếm' }).fill('bien hoa')
  await expect(page.getByText('Không tìm được, thử lại sau')).toBeVisible()
})

test('the loading state appears while the overview is slow', async ({ page, watch }) => {
  await page.route('**/analytics/overview', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800))
    await route.continue()
  })
  await page.goto('/dashboard')
  await expect(page.getByText('Đang tải tổng quan...')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tổng quan thị trường Đồng Nai')
})
