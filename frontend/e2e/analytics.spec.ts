import { expect, getJson, test } from './helpers'

interface Ranking {
  items: { province_name: string; province_code: string; value: number }[]
}

test('metric and order toggles change the ranking to match the API', async ({ page, request, watch }) => {
  const byDensity = await getJson<Ranking>(request, '/population/rankings?metric=population_density&order=desc&limit=1')
  const byDensityAsc = await getJson<Ranking>(request, '/population/rankings?metric=population_density&order=asc&limit=1')
  await page.goto('/population')
  const metric = page.getByRole('group', { name: 'Metric' })
  await metric.getByRole('button', { name: 'Density' }).click()
  await expect(page).toHaveURL(/metric=population_density/)
  await expect(page.locator('table').nth(1).locator('tbody tr').first()).toContainText(byDensity.items[0].province_name)
  await page.getByRole('group', { name: 'Order' }).getByRole('button', { name: 'Lowest first' }).click()
  await expect(page).toHaveURL(/order=asc/)
  await expect(page.locator('table').nth(1).locator('tbody tr').first()).toContainText(byDensityAsc.items[0].province_name)
})

test('comparison needs two provinces and shows both once selected', async ({ page, watch }) => {
  await page.goto('/population')
  await expect(page.getByText('Select at least two provinces to compare.')).toBeVisible()
  await page.locator('select').selectOption('79')
  await expect(page.getByText('Select at least two provinces to compare.')).toBeVisible()
  await page.locator('select').selectOption('01')
  const comparison = page.locator('table').nth(2)
  await expect(comparison).toContainText('Hồ Chí Minh')
  await expect(comparison).toContainText('Hà Nội')
  await expect(page).toHaveURL(/compare=79(%2C|,)01/)
  await page.getByRole('button', { name: 'Remove Hà Nội' }).click()
  await expect(page.getByText('Select at least two provinces to compare.')).toBeVisible()
})
