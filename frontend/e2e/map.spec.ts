import { expect, test } from './helpers'

test('clicking a province opens a popup whose link opens its detail page', async ({ page, watch }) => {
  await page.goto('/map')
  const paths = page.locator('path.leaflet-interactive')
  await expect(paths).toHaveCount(34)
  const largest = await paths.evaluateAll((elements) => {
    let best = 0
    let bestArea = -1
    elements.forEach((element, index) => {
      const box = element.getBoundingClientRect()
      const area = box.width * box.height
      if (area > bestArea) {
        bestArea = area
        best = index
      }
    })
    return best
  })
  await paths.nth(largest).dispatchEvent('click')
  const popup = page.locator('.leaflet-popup-content')
  await expect(popup).toBeVisible()
  await popup.getByRole('link', { name: 'View details' }).click()
  await expect(page).toHaveURL(/\/provinces\/\d{2}$/)
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible()
})

test('population density layer colours the map and shows the legend', async ({ page, watch }) => {
  await page.goto('/map')
  await page.getByRole('button', { name: 'Population density' }).click()
  await expect(page).toHaveURL(/layer=density/)
  await expect(page.getByRole('button', { name: 'Population density' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Population density (persons/km²)')).toBeVisible()
  const fills = await page.locator('path.leaflet-interactive').evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('fill')),
  )
  expect(new Set(fills).size).toBeGreaterThanOrEqual(5)

  await page.getByRole('button', { name: 'Boundaries' }).click()
  await expect(page).not.toHaveURL(/layer=density/)
  await expect(page.getByRole('button', { name: 'Boundaries' })).toHaveAttribute('aria-pressed', 'true')
})
