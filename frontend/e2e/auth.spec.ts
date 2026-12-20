import { expect, test } from './helpers'

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('shows the map without panels or tabs', async ({ page, watch }) => {
    watch.allowed.push(/accounts\.google\.com/)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bản đồ')
    await expect(page.getByTestId('map')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Lớp bản đồ' })).toHaveCount(0)
    await expect(page.getByRole('complementary')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Chính' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Đăng xuất' })).toHaveCount(0)
  })

  for (const path of ['/analytics', '/scoring']) {
    test(`${path} redirects to the map`, async ({ page, watch }) => {
      await page.goto(path)
      await expect(page).toHaveURL(/\/$/)
    })
  }
})

test.describe('signed in', () => {
  test('shows the user, the panels and sign out returns to the map only', async ({ page, watch }) => {
    await page.goto('/')
    await expect(page.getByRole('region', { name: 'Lớp bản đồ' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Chính' }).getByRole('link')).toHaveCount(1)
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await expect(page.getByRole('region', { name: 'Lớp bản đồ' })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Chính' })).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('viwhi_token'))).toBeNull()
  })

  test('an invalid stored token is dropped', async ({ page, watch }) => {
    watch.allowed.push(/401 .*\/auth\/me/)
    await page.addInitScript(() => localStorage.setItem('viwhi_token', 'garbage'))
    await page.goto('/analytics')
    await expect(page).toHaveURL(/\/$/)
    expect(await page.evaluate(() => localStorage.getItem('viwhi_token'))).toBeNull()
  })
})
