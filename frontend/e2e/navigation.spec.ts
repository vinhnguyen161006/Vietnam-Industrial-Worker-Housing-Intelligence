import { expect, expectHeading, test } from './helpers'

test('the top bar has three tabs that open the pages', async ({ page, watch }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Chính' })
  await expect(nav.getByRole('link')).toHaveCount(3)
  await nav.getByRole('link', { name: 'Phân tích' }).click()
  await expect(page).toHaveURL(/\/analytics$/)
  await expectHeading(page, 'Phân tích · Đồng Nai')
  await nav.getByRole('link', { name: 'Chấm điểm' }).click()
  await expect(page).toHaveURL(/\/scoring$/)
  await expectHeading(page, 'Chấm điểm xã, phường · Đồng Nai')
  await nav.getByRole('link', { name: 'Bản đồ' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test.describe('signed out', () => {
  test.use({ signedIn: false })

  for (const path of ['/analytics', '/scoring']) {
    test(`${path} redirects to the map`, async ({ page, watch }) => {
      watch.allowed.push(/accounts\.google\.com/)
      await page.goto(path)
      await expect(page).toHaveURL(/\/$/)
    })
  }
})

for (const path of ['/map', '/population', '/explorer', '/parks', '/housing', '/decision-support', '/provinces/75']) {
  test(`removed route ${path} shows the not found message`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByText('Trang này không tồn tại.')).toBeVisible()
  })
}

test('an unknown route shows the not found message', async ({ page, watch }) => {
  await page.goto('/khong-ton-tai')
  await expect(page.getByText('Trang này không tồn tại.')).toBeVisible()
  await page.getByRole('link', { name: 'Về bản đồ' }).click()
  await expect(page).toHaveURL(/\/$/)
})
