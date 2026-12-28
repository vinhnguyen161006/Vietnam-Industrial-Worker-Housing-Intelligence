import { expect, fulfillJson, test } from './helpers'

const SITES = '/report?a=10.95000,106.85000&b=10.93000,107.24000&r=3&groups=cafe'
const PRINT = { name: 'In hoặc lưu PDF' }

test('the report gathers both sites and prints without the application frame', async ({ page, watch }) => {
  await page.goto(SITES)
  const print = page.getByRole('button', PRINT)
  await expect(print).toBeEnabled({ timeout: 25000 })
  await expect(page.getByRole('region', { name: 'Trong bán kính 3 km' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Vị trí A: vùng đi xe máy' })).toContainText('15 phút')
  await expect(page.getByRole('region', { name: /^Khoảng trống thị trường: cà phê/ })).toContainText(/Vị trí A thuộc/)

  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('complementary', { name: 'Điều hướng chính' })).toBeHidden()
  await expect(print).toBeHidden()
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []
  expect(pages.length).toBeGreaterThan(1)
})

test('one failed part does not block the rest of the report', async ({ page, watch }) => {
  watch.allowed.push(/503 .*\/market-gap\/validation/)
  await page.route('**/spatial/market-gap/validation', (route) => fulfillJson(route, { error: { code: 'x', message: 'down', details: null } }, 503))
  await page.goto(SITES)
  await expect(page.getByRole('region', { name: 'Mô hình khớp thực tế đến đâu?' }).getByRole('alert')).toContainText('Không tải được')
  await expect(page.getByRole('button', PRINT)).toBeEnabled({ timeout: 25000 })
})

test('the print button waits for the data', async ({ page, watch }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/spatial/isochrone', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(SITES)
  await expect(page.getByRole('region', { name: 'Trong bán kính 3 km' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đang chuẩn bị báo cáo...' })).toBeDisabled()
  release()
  await expect(page.getByRole('button', PRINT)).toBeEnabled({ timeout: 25000 })
})

test('an empty or broken link guides the reader', async ({ page, watch }) => {
  await page.goto('/report')
  await expect(page.getByRole('link', { name: 'Chọn vị trí trên bản đồ' })).toBeVisible()
  await page.goto('/report?a=xyz')
  await expect(page.getByRole('alert')).toContainText('không hợp lệ')
})

test('the tools link to the report', async ({ page, watch }) => {
  await page.goto('/map?tool=sites&a=10.95000,106.85000&b=10.93000,107.24000')
  await page.getByRole('link', { name: 'Xuất báo cáo' }).click()
  await expect(page).toHaveURL(/\/report\?a=/)
})
