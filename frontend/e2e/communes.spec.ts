import { expect, test } from './helpers'

test('selecting Bắc Ninh lists its 99 communes and a commune opens its profile', async ({ page, watch }) => {
  await page.goto('/map?province=24')
  await expect(page.getByRole('heading', { level: 3, name: 'Communes and wards (99)' })).toBeVisible()
  const list = page.locator('ol').filter({ has: page.getByRole('button', { name: /^Bắc Giang/ }) })
  await list.getByRole('button', { name: /^Bắc Giang/ }).click()
  await expect(page).toHaveURL(/commune=07210/)
  await expect(page.getByRole('heading', { level: 3, name: 'Bắc Giang' })).toBeVisible()
  await expect(page.getByText('Area is the GIS area of the boundary')).toBeVisible()
})

test('a commune outside the three localities shows no population data', async ({ page, watch }) => {
  await page.goto('/map?province=01&commune=00004')
  await expect(page.getByRole('heading', { level: 3, name: 'Ba Đình' })).toBeVisible()
  await expect(page.getByText('No data').first()).toBeVisible()
})

test('commune data checks list the locality count and population reconciliation', async ({ page, watch }) => {
  await page.goto('/map?province=31')
  await expect(page.getByText('commune count')).toBeVisible()
  await expect(page.getByText('population reconciliation')).toBeVisible()
})

test('the top 10 communes by density and the two-commune comparison are shown', async ({ page, watch }) => {
  await page.goto('/map?province=24&commune=07210')
  await expect(page.getByRole('heading', { level: 3, name: 'Top 10 communes by density' })).toBeVisible()
  const compare = page.getByRole('region', { name: 'Compare two communes' })
  await compare.getByRole('combobox').selectOption({ index: 1 })
  await expect(compare.getByRole('table')).toBeVisible()
  await expect(compare.getByRole('columnheader')).toHaveCount(3)
})
