import { expect, test } from './helpers'

const PAGES = ['/', '/map', '/population', '/explorer', '/provinces/01', '/decision-support']

test('the mobile menu opens, navigates and closes', async ({ page, watch }) => {
  await page.goto('/')
  const menuButton = page.getByRole('button', { name: 'Menu' })
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  await menuButton.click()
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
  await page.locator('#mobile-nav').getByRole('link', { name: 'Data Explorer' }).click()
  await expect(page).toHaveURL(/\/explorer$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Data Explorer')
  await expect(page.locator('#mobile-nav')).toHaveCount(0)
})

for (const path of PAGES) {
  test(`${path} has no horizontal overflow on a phone`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
