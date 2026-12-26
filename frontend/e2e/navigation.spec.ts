import { expect, expectHeading, test } from './helpers'

const PAGES = [
  { link: 'Tổng quan', path: /\/dashboard$/, heading: 'Tổng quan Đồng Nai' },
  { link: 'Bản đồ', path: /\/map$/, heading: 'Bản đồ' },
  { link: 'Dân số', path: /\/analytics\/population$/, heading: 'Dân số' },
  { link: 'Điểm quan tâm', path: /\/analytics\/poi$/, heading: 'Điểm quan tâm' },
  { link: 'Doanh nghiệp', path: /\/analytics\/business$/, heading: 'Doanh nghiệp' },
  { link: 'So sánh khu vực', path: /\/compare$/, heading: 'So sánh khu vực' },
  { link: 'Phân tích không gian', path: /\/spatial-analysis$/, heading: 'Phân tích không gian' },
  { link: 'Nguồn dữ liệu', path: /\/data-sources$/, heading: 'Nguồn dữ liệu' },
  { link: 'Nhà ở công nhân', path: /\/extension\/housing$/, heading: 'Nhà ở công nhân · Đồng Nai' },
  { link: 'Chấm điểm vị trí', path: /\/extension\/scoring$/, heading: 'Chấm điểm vị trí nhà ở công nhân · Đồng Nai' },
]

test('the root redirects to the dashboard', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('the sidebar opens every page', async ({ page, watch }) => {
  await page.goto('/dashboard')
  const nav = page.getByRole('navigation', { name: 'Chính' })
  await expect(nav.getByRole('link')).toHaveCount(PAGES.length)
  for (const item of PAGES) {
    await nav.getByRole('link', { name: item.link, exact: true }).click()
    await expect(page).toHaveURL(item.path)
    await expectHeading(page, item.heading)
  }
})

test('the sidebar is always collapsed to icons', async ({ page, watch }) => {
  await page.addInitScript(() => localStorage.setItem('viwhi_sidebar_collapsed', '0'))
  await page.goto('/dashboard')
  await expect(page.getByRole('complementary', { name: 'Điều hướng chính' })).toHaveCSS('width', '64px')
  await expect(page.getByRole('button', { name: /thanh bên/ })).toHaveCount(0)
})

test('there is no sign-in', async ({ page, watch }) => {
  await page.goto('/dashboard')
  await expectHeading(page, 'Tổng quan Đồng Nai')
  await expect(page.getByRole('button', { name: /Google|Đăng/ })).toHaveCount(0)
})

for (const path of ['/analytics', '/scoring', '/population', '/explorer', '/parks', '/admin/data', '/khong-ton-tai']) {
  test(`${path} shows the not found message`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByText('Trang này không tồn tại.')).toBeVisible()
  })
}
