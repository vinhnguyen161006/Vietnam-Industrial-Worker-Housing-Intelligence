import { expect, test } from './helpers'

const PAGES = ['/', '/?province=75&layer=gap', '/?province=24&layer=score', '/analytics', '/scoring']

test('the mobile menu opens, navigates and closes', async ({ page, watch }) => {
  await page.goto('/')
  const menuButton = page.getByRole('button', { name: 'Menu' })
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  await menuButton.click()
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
  await page.locator('#mobile-nav').getByRole('link', { name: 'Phân tích' }).click()
  await expect(page).toHaveURL(/\/analytics$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Phân tích')
  await expect(page.locator('#mobile-nav')).toHaveCount(0)
})

test('the map layer panel starts collapsed on a phone', async ({ page, watch }) => {
  await page.goto('/')
  const toggle = page.getByRole('region', { name: 'Lớp bản đồ' }).getByRole('button').first()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(page.getByRole('radio', { name: 'Thiếu hụt nhà ở' })).toBeVisible()
})

for (const path of PAGES) {
  test(`${path} has no horizontal overflow on a phone`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

test('a selected province shows the info panel on a phone', async ({ page, watch }) => {
  await page.goto('/?province=24')
  await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true')
  await expect(page.getByTestId('map')).toHaveAttribute('data-selected-provinces', '24')
  await expect(page.getByRole('complementary', { name: 'Thông tin' }).getByRole('heading', { name: 'Bắc Ninh' })).toBeVisible()
})
