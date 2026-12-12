import { expect, getJson, test } from './helpers'

interface Detail {
  province_name: string
  population_rank: number
  density_rank: number
  province_count: number
}

test('detail page matches the API and links to the map', async ({ page, request, watch }) => {
  const detail = await getJson<Detail>(request, '/provinces/01')
  await page.goto('/provinces/01')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(detail.province_name)
  await expect(page.getByText(`Rank ${detail.population_rank} of ${detail.province_count}`)).toBeVisible()
  await expect(page.getByText(`rank ${detail.density_rank} of ${detail.province_count}`)).toBeVisible()
  await page.getByRole('link', { name: 'View on map' }).click()
  await expect(page).toHaveURL(/\/map\?province=01$/)
})

test('unknown province code shows a not found panel with a link back', async ({ page, watch }) => {
  watch.allowed.push(/\/api\/v1\/provinces\/99/)
  await page.goto('/provinces/99')
  await expect(page.getByText('Province 99 was not found.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Open Data Explorer' }).click()
  await expect(page).toHaveURL(/\/explorer$/)
})

test('back to explorer link returns to the explorer', async ({ page, watch }) => {
  await page.goto('/provinces/01')
  await page.getByRole('link', { name: '← Back to explorer' }).click()
  await expect(page).toHaveURL(/\/explorer$/)
})
