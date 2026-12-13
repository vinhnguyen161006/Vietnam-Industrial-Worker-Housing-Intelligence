import { expect, expectHeading, test } from './helpers'

const NAV = [
  { label: 'Phân tích', path: /\/analytics$/, heading: 'Phân tích' },
  { label: 'Chấm điểm', path: /\/scoring$/, heading: 'Chấm điểm xã, phường' },
  { label: 'Bản đồ', path: /\/$/, heading: 'Bản đồ' },
]

test('the top bar has three tabs and each opens its page', async ({ page, watch }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Chính' })
  await expect(nav.getByRole('link')).toHaveCount(3)
  for (const item of NAV) {
    await nav.getByRole('link', { name: item.label }).click()
    await expect(page).toHaveURL(item.path)
    await expectHeading(page, item.heading)
  }
})

const REDIRECTS: [string, RegExp][] = [
  ['/map', /\/$/],
  ['/population', /\/analytics$/],
  ['/explorer', /\/analytics$/],
  ['/parks', /\/analytics$/],
  ['/housing', /\/analytics$/],
  ['/decision-support', /\/scoring$/],
  ['/provinces/24', /\/\?province=24$/],
]

for (const [from, to] of REDIRECTS) {
  test(`old route ${from} redirects`, async ({ page, watch }) => {
    await page.goto(from)
    await expect(page).toHaveURL(to)
  })
}

test('an unknown route shows the not found message', async ({ page, watch }) => {
  await page.goto('/khong-ton-tai')
  await expect(page.getByText('Trang này không tồn tại.')).toBeVisible()
  await page.getByRole('link', { name: 'Về bản đồ' }).click()
  await expect(page).toHaveURL(/\/$/)
})
