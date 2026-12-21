import { expect, getJson, test, type Overview } from './helpers'

const BAD_CSV = 'name,category,subtype,lat,lng\n,food,cafe,10.95,106.85\nZZ E2E Bad,shop,cafe,10.95,106.85\nZZ E2E Far,food,cafe,21.0,105.8\n'
const GOOD_CSV = 'name,category,subtype,lat,lng\nZZ E2E Preview,food,cafe,10.95,106.85\n'

test('the admin page shows the counts that match the API', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  await page.goto('/admin/data')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quản lý dữ liệu')
  await expect(page.getByRole('region', { name: 'Điểm quan tâm' }).first()).toContainText(String(overview.kpis.pois).replace(/\B(?=(\d{3})+(?!\d))/g, '.'))
})

test('a file with errors lists them and cannot be committed', async ({ page, request, watch }) => {
  const before = (await getJson<Overview>(request, '/analytics/overview')).kpis.pois
  await page.goto('/admin/data')
  const wizard = page.getByRole('region', { name: 'Nhập dữ liệu' })
  await expect(wizard.getByRole('button', { name: '3. Xem trước' })).toBeDisabled()
  await wizard.locator('input[type=file]').setInputFiles({ name: 'e2e-bad.csv', mimeType: 'text/csv', buffer: Buffer.from(BAD_CSV) })
  await wizard.getByRole('button', { name: '3. Xem trước' }).click()
  await expect(wizard.getByText(/dòng lỗi/)).toBeVisible()
  await expect(wizard.getByText('Name is required')).toBeVisible()
  await expect(wizard.getByText(/Unknown category shop/)).toBeVisible()
  await expect(wizard.getByText(/outside Dong Nai/)).toBeVisible()
  await expect(wizard.getByRole('button', { name: '4. Nạp vào hệ thống' })).toBeDisabled()
  expect((await getJson<Overview>(request, '/analytics/overview')).kpis.pois).toBe(before)
})

test('a valid preview writes nothing and the reset button clears the wizard', async ({ page, request, watch }) => {
  const before = (await getJson<Overview>(request, '/analytics/overview')).kpis.pois
  await page.goto('/admin/data')
  const wizard = page.getByRole('region', { name: 'Nhập dữ liệu' })
  await wizard.locator('input[type=file]').setInputFiles({ name: 'e2e-good.csv', mimeType: 'text/csv', buffer: Buffer.from(GOOD_CSV) })
  await wizard.getByRole('button', { name: '3. Xem trước' }).click()
  await expect(wizard.getByText(/Sẵn sàng nạp/)).toBeVisible()
  await expect(wizard.getByRole('button', { name: '4. Nạp vào hệ thống' })).toBeEnabled()
  expect((await getJson<Overview>(request, '/analytics/overview')).kpis.pois).toBe(before)
  await wizard.getByRole('button', { name: 'Làm lại' }).click()
  await expect(wizard.getByText(/Sẵn sàng nạp/)).toHaveCount(0)
})

test('an unsupported file type is reported', async ({ page, watch }) => {
  watch.allowed.push(/422 .*\/datasets\/import/)
  await page.goto('/admin/data')
  const wizard = page.getByRole('region', { name: 'Nhập dữ liệu' })
  await wizard.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') })
  await wizard.getByRole('button', { name: '3. Xem trước' }).click()
  await expect(wizard.getByRole('alert')).toContainText('Unsupported file type')
})

test('the record tables list rows with working actions', async ({ page, watch }) => {
  await page.goto('/admin/data')
  const table = page.getByRole('region', { name: 'Điểm quan tâm' }).last()
  await expect(table.getByRole('row').nth(1)).toBeVisible()
  await table.getByRole('button', { name: 'Bản đồ' }).first().click()
  await expect(page).toHaveURL(/\/map\?poi=\d+/)
})

test('the validation and history sections are visible', async ({ page, watch }) => {
  await page.goto('/admin/data')
  await expect(page.getByRole('region', { name: 'Kiểm tra dữ liệu' })).toContainText('Đầy đủ')
  await expect(page.getByRole('region', { name: 'Lịch sử nhập' })).toBeVisible()
})
