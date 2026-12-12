import { expect, formatInteger, getJson, test } from './helpers'

interface Overview {
  total_population: number
  province_count: number
  national_density: number
  top_population: { province_name: string; province_code: string }
}

test('overview KPIs match the dashboard API', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/dashboard/overview')
  await page.goto('/')
  const kpis = page.getByRole('region', { name: 'Key figures' })
  await expect(kpis).toContainText(formatInteger(overview.total_population))
  await expect(kpis).toContainText(overview.top_population.province_name)
  await expect(kpis).not.toContainText('NaN')
  await expect(kpis).not.toContainText('undefined')
})

test('overview renders the population and density charts', async ({ page, watch }) => {
  await page.goto('/')
  await expect.poll(() => page.locator('canvas').count(), { timeout: 15000 }).toBeGreaterThanOrEqual(2)
})

test('a key figure province link opens its detail page', async ({ page, watch }) => {
  await page.goto('/')
  await page.getByRole('region', { name: 'Key figures' }).locator('a[href^="/provinces/"]').first().click()
  await expect(page).toHaveURL(/\/provinces\/\d{2}$/)
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible()
})
