import { expect, getJson, test } from './helpers'

interface Ranking {
  items: { province_name: string; score: number }[]
}

test('formula, disclaimer and limits are shown', async ({ page, watch }) => {
  await page.goto('/decision-support')
  await expect(page.getByText('Score = 0.5 × PopulationScore + 0.5 × DensityScore')).toBeVisible()
  await expect(page.getByText('not an investment feasibility assessment')).toBeVisible()
  await expect(page.getByText('Limits of population data')).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(34)
})

test('the first ranking row matches the API', async ({ page, request, watch }) => {
  const ranking = await getJson<Ranking>(request, '/decision-support/rankings')
  await page.goto('/decision-support')
  await expect(page.locator('tbody tr').first()).toContainText(ranking.items[0].province_name)
  await expect(page.locator('tbody tr').first()).toContainText(ranking.items[0].score.toFixed(1))
})

test('population weight slider re-scores and reset restores the default', async ({ page, request, watch }) => {
  await page.goto('/decision-support')
  await page.locator('#population-weight').fill('1')
  await expect(page).toHaveURL(/wp=1/)
  await expect(page.getByText('Population 1.00 · Density 0.00')).toBeVisible()
  const population = await getJson<Ranking>(
    request,
    '/decision-support/rankings?population_weight=1&density_weight=0',
  )
  await expect(page.locator('tbody tr').first()).toContainText(population.items[0].province_name)
  await page.getByRole('button', { name: 'Reset to 0.5 / 0.5' }).click()
  await expect(page).not.toHaveURL(/wp=/)
  await expect(page.getByText('Population 0.50 · Density 0.50')).toBeVisible()
})

test('deep link weight is used and an invalid weight falls back to the default', async ({ page, watch }) => {
  await page.goto('/decision-support?wp=0.7')
  await expect(page.getByText('Score = 0.7 × PopulationScore + 0.3 × DensityScore')).toBeVisible()
  await page.goto('/decision-support?wp=9')
  await expect(page.getByText('Population 0.50 · Density 0.50')).toBeVisible()
})

test('comparing two provinces shows the breakdown table and chart', async ({ page, watch }) => {
  await page.goto('/decision-support')
  const picker = page.locator('select')
  await picker.selectOption('79')
  await picker.selectOption('01')
  await expect(page.getByText('Population contribution (0.5 ×)')).toBeVisible()
  await expect(page.locator('table').nth(1)).toContainText('88.4')
  await expect(page.locator('canvas').first()).toBeVisible()
})

test('a ranking row opens the province detail page while comparing', async ({ page, watch }) => {
  await page.goto('/decision-support?compare=79,01')
  await expect(page.getByText('Population contribution (0.5 ×)')).toBeVisible()
  await page.locator('tbody a', { hasText: 'Hà Nội' }).first().click()
  await expect(page).toHaveURL(/\/provinces\/01$/)
})
