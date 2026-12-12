import { expect, expectHeading, test } from './helpers'

const SIDEBAR_LINKS = [
  { label: 'Overview', path: '/', title: 'Overview Dashboard' },
  { label: 'Interactive Map', path: '/map', title: 'Interactive Vietnam Map' },
  { label: 'Population Analytics', path: '/population', title: 'Population Analytics' },
  { label: 'Data Explorer', path: '/explorer', title: 'Data Explorer' },
  { label: 'Decision Support', path: '/decision-support', title: 'Decision Support' },
] as const

test('every sidebar link opens its page and title', async ({ page, watch }) => {
  await page.goto('/')
  for (const link of SIDEBAR_LINKS) {
    await page.locator('aside nav').getByRole('link', { name: link.label, exact: true }).click()
    await expect(page).toHaveURL((url) => url.pathname === link.path)
    await expectHeading(page, link.title)
  }
})

test('topbar search selects a province on the map, accents optional', async ({ page, watch }) => {
  await page.goto('/')
  const search = page.getByPlaceholder('Search province...')
  await search.fill('ha noi')
  await expect(page.getByRole('option').first()).toContainText('Hà Nội')
  await search.press('Enter')
  await expect(page).toHaveURL(/\/map\?province=01$/)
  await expect(page.locator('.leaflet-popup-content')).toContainText('Hà Nội')
})

test('unknown route shows a not found page inside the layout', async ({ page, watch }) => {
  await page.goto('/this-page-does-not-exist')
  await expectHeading(page, 'Page not found')
  await expect(page.getByText('This page does not exist.')).toBeVisible()
  await page.getByRole('link', { name: 'Back to overview' }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await expectHeading(page, 'Overview Dashboard')
})
