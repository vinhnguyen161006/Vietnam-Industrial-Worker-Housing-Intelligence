import { expect, test } from './helpers'

const SERVICE_DOWN = JSON.stringify({
  error: { code: 'database_unavailable', message: 'The database is not reachable', details: null },
})

test('the map shows an error state when the API fails and recovers when it returns', async ({ page, watch }) => {
  watch.allowed.push(/\/api\/v1\//)
  await page.route('**/api/v1/**', (route) =>
    route.request().url().includes('/auth/me')
      ? route.continue()
      : route.fulfill({ status: 503, contentType: 'application/json', body: SERVICE_DOWN }),
  )
  await page.goto('/')
  await expect(page.getByText(/Không tải được ranh giới xã, phường/).first()).toBeVisible()
  await page.unroute('**/api/v1/**')
  await page.getByRole('button', { name: 'Thử lại' }).first().click()
  await expect(page.getByText(/Không tải được ranh giới xã, phường/)).toHaveCount(0)
})

test('the info panel shows an error state with a retry when the market summary fails', async ({ page, watch }) => {
  watch.allowed.push(/\/market\/summary/)
  await page.route('**/market/summary', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: SERVICE_DOWN }))
  await page.goto('/')
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await expect(panel.getByText(/Không tải được thông tin/)).toBeVisible()
  await page.unroute('**/market/summary')
  await panel.getByRole('button', { name: 'Thử lại' }).click()
  await expect(panel.getByRole('heading', { name: 'Đồng Nai' })).toBeVisible()
})
