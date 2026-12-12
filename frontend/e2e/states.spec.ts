import { expect, test } from './helpers'

const PAGES = ['/', '/map', '/population', '/explorer', '/decision-support', '/provinces/01']

const SERVICE_DOWN = JSON.stringify({
  error: { code: 'database_unavailable', message: 'The database is not reachable', details: null },
})

for (const path of PAGES) {
  test(`${path} shows an error state when the API fails and recovers when it returns`, async ({ page, watch }) => {
    watch.allowed.push(/\/api\/v1\//)
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: SERVICE_DOWN }),
    )
    await page.goto(path)
    await expect(page.getByText(/Could not load/).first()).toBeVisible()
    await page.unroute('**/api/v1/**')
    await page.reload()
    await expect(page.getByText(/Could not load/)).toHaveCount(0)
  })
}

test('explorer shows the empty state when no province matches', async ({ page, watch }) => {
  await page.route(
    (url) => url.pathname === '/api/v1/population',
    async (route) => {
      const response = await route.fetch()
      const body = await response.json()
      await route.fulfill({ response, json: { ...body, items: [], total: 0 } })
    },
  )
  await page.goto('/explorer')
  await expect(page.getByText('No province matches the current filters.')).toBeVisible()
})
