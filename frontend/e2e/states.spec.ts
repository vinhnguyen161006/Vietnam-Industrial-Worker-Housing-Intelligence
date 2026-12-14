import { expect, test } from './helpers'

const SERVICE_DOWN = JSON.stringify({
  error: { code: 'database_unavailable', message: 'The database is not reachable', details: null },
})

const PAGES: [string, RegExp][] = [
  ['/', /Không tải được ranh giới tỉnh/],
  ['/analytics', /Không tải được dữ liệu/],
  ['/scoring', /Không tính được điểm/],
]

for (const [path, message] of PAGES) {
  test(`${path} shows an error state when the API fails and recovers when it returns`, async ({ page, watch }) => {
    watch.allowed.push(/\/api\/v1\//)
    await page.route('**/api/v1/**', (route) =>
      route.request().url().includes('/auth/me')
        ? route.continue()
        : route.fulfill({ status: 503, contentType: 'application/json', body: SERVICE_DOWN }),
    )
    await page.goto(path)
    await expect(page.getByText(message).first()).toBeVisible()
    await page.unroute('**/api/v1/**')
    await page.getByRole('button', { name: 'Thử lại' }).first().click()
    await expect(page.getByText(message)).toHaveCount(0)
  })
}

test('the scoring page shows the empty state when nothing can be scored', async ({ page, watch }) => {
  await page.route(
    (url) => url.pathname === '/api/v1/score',
    async (route) => {
      const response = await route.fetch()
      const body = await response.json()
      await route.fulfill({ response, json: { ...body, items: [], total: 0 } })
    },
  )
  await page.goto('/scoring')
  await expect(page.getByText('Chưa có dữ liệu để chấm điểm.')).toBeVisible()
})
