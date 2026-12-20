import { expect, expectHeading, test } from './helpers'

test('the top bar has one tab that opens the map', async ({ page, watch }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Chính' })
  await expect(nav.getByRole('link')).toHaveCount(1)
  await nav.getByRole('link', { name: 'Bản đồ' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expectHeading(page, 'Bản đồ')
})

const REDIRECTS = ['/map', '/analytics', '/scoring', '/population', '/explorer', '/parks', '/housing', '/decision-support', '/provinces/75']

for (const from of REDIRECTS) {
  test(`old route ${from} redirects to the map`, async ({ page, watch }) => {
    await page.goto(from)
    await expect(page).toHaveURL(/\/$/)
  })
}

test('an unknown route shows the not found message', async ({ page, watch }) => {
  await page.goto('/khong-ton-tai')
  await expect(page.getByText('Trang này không tồn tại.')).toBeVisible()
  await page.getByRole('link', { name: 'Về bản đồ' }).click()
  await expect(page).toHaveURL(/\/$/)
})
