import { expect, expectHeading, signInToken, test } from './helpers'

const PAGES = [
  { link: 'Tổng quan', path: /\/dashboard$/, heading: 'Tổng quan thị trường Đồng Nai' },
  { link: 'Bản đồ', path: /\/map$/, heading: 'Bản đồ' },
  { link: 'Dân số', path: /\/analytics\/population$/, heading: 'Phân tích dân số' },
  { link: 'Điểm quan tâm', path: /\/analytics\/poi$/, heading: 'Điểm quan tâm' },
  { link: 'Doanh nghiệp', path: /\/analytics\/business$/, heading: 'Doanh nghiệp' },
  { link: 'So sánh khu vực', path: /\/compare$/, heading: 'So sánh khu vực' },
  { link: 'Phân tích không gian', path: /\/spatial-analysis$/, heading: 'Phân tích không gian' },
  { link: 'Nguồn dữ liệu', path: /\/data-sources$/, heading: 'Nguồn dữ liệu' },
  { link: 'Quản lý dữ liệu', path: /\/admin\/data$/, heading: 'Quản lý dữ liệu' },
  { link: 'Nhà ở công nhân', path: /\/extension\/housing$/, heading: 'Nhà ở công nhân · Đồng Nai' },
  { link: 'Chấm điểm vị trí', path: /\/extension\/scoring$/, heading: 'Chấm điểm vị trí nhà ở công nhân · Đồng Nai' },
]

test('the root redirects to the dashboard', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('the sidebar opens every page for an administrator', async ({ page, watch }) => {
  await page.goto('/dashboard')
  const nav = page.getByRole('navigation', { name: 'Chính' })
  await expect(nav.getByRole('link')).toHaveCount(PAGES.length)
  for (const item of PAGES) {
    await nav.getByRole('link', { name: item.link, exact: true }).click()
    await expect(page).toHaveURL(item.path)
    await expectHeading(page, item.heading)
  }
})

test('the sidebar collapses to icons and remembers the choice', async ({ page, watch }) => {
  await page.goto('/dashboard')
  const sidebar = page.getByRole('complementary', { name: 'Điều hướng chính' })
  await expect(sidebar).toHaveCSS('width', '248px')
  await page.getByRole('button', { name: 'Thu gọn thanh bên' }).click()
  await expect(sidebar).toHaveCSS('width', '64px')
  await page.reload()
  await expect(sidebar).toHaveCSS('width', '64px')
  await page.getByRole('button', { name: 'Mở rộng thanh bên' }).click()
  await expect(sidebar).toHaveCSS('width', '248px')
})

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('every public page opens and the admin page is hidden', async ({ page, watch }) => {
    watch.allowed.push(/accounts\.google\.com/)
    await page.goto('/dashboard')
    await expect(page.getByRole('navigation', { name: 'Chính' }).getByRole('link')).toHaveCount(PAGES.length - 1)
    await expect(page.getByRole('link', { name: 'Quản lý dữ liệu' })).toHaveCount(0)
    await page.goto('/admin/data')
    await expect(page).toHaveURL(/\/dashboard$/)
  })
})

test('a signed-in visitor who is not an administrator is redirected from the admin page', async ({ page, watch }) => {
  await page.addInitScript((value) => localStorage.setItem('viwhi_token', value), signInToken('visitor@example.com'))
  await page.goto('/admin/data')
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('link', { name: 'Quản lý dữ liệu' })).toHaveCount(0)
})

test('sign out keeps the public pages and drops the token', async ({ page, watch }) => {
  watch.allowed.push(/accounts\.google\.com/)
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('link', { name: 'Quản lý dữ liệu' })).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('viwhi_token'))).toBeNull()
})

test('an invalid stored token is dropped', async ({ page, watch }) => {
  watch.allowed.push(/401 .*\/auth\/me/, /accounts\.google\.com/)
  await page.addInitScript(() => localStorage.setItem('viwhi_token', 'garbage'))
  await page.goto('/admin/data')
  await expect(page).toHaveURL(/\/dashboard$/)
  expect(await page.evaluate(() => localStorage.getItem('viwhi_token'))).toBeNull()
})

for (const path of ['/analytics', '/scoring', '/population', '/explorer', '/parks', '/khong-ton-tai']) {
  test(`${path} shows the not found message`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByText('Trang này không tồn tại.')).toBeVisible()
  })
}
