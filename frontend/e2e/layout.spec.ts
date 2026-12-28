import { expect, test } from './helpers'

const PAGES = ['/dashboard', '/map', '/map?tool=route&a=10.95000,106.85000&b=10.93000,107.24000', '/map?tool=reach&a=10.95000,106.85000', '/map?tool=suggest&commune=26041', '/analytics/population', '/analytics/poi', '/analytics/business', '/compare?communes=26020,26041', '/map?tool=gap', '/map?tool=sites&a=10.95000,106.85000&b=10.93000,107.24000', '/map?tool=reach&by=time&a=10.95000,106.85000', '/map?tool=grid', '/map?tool=checklist', '/map?tool=plans&a=10.95000,106.85000', '/report?a=10.95000,106.85000&b=10.93000,107.24000&r=3&groups=cafe', '/data-sources', '/extension/housing', '/extension/scoring']

test('the sidebar is a drawer on a phone', async ({ page, watch }) => {
  await page.goto('/dashboard')
  const sidebar = page.getByRole('complementary', { name: 'Điều hướng chính' })
  await expect(sidebar).not.toBeInViewport()
  await page.getByRole('button', { name: 'Mở menu' }).click()
  await expect(sidebar).toBeInViewport()
  await sidebar.getByRole('link', { name: 'Dân số', exact: true }).click()
  await expect(page).toHaveURL(/\/analytics\/population$/)
  await expect(sidebar).not.toBeInViewport()
})

test('the map layer panel can be collapsed on a phone', async ({ page, watch }) => {
  await page.goto('/map')
  const toggle = page.getByRole('region', { name: 'Lớp bản đồ' }).getByRole('button', { name: 'Lớp dữ liệu' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(page.getByRole('checkbox', { name: 'Ranh giới tỉnh' })).toBeVisible()
})

for (const path of PAGES) {
  test(`${path} has no horizontal overflow on a phone`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
