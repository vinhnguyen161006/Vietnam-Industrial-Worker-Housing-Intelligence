import { expect, formatInteger, getJson, test, type Overview } from './helpers'

interface Stats {
  commune_code: string
  commune_name: string
  population: number | null
  poi_total: number
}

test('one commune asks for more, and two to four are compared against the API', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  const [a, b, c] = overview.top_population
  const stats = await getJson<Stats>(request, `/communes/${a.commune_code}/statistics`)
  await page.goto(`/compare?communes=${a.commune_code}`)
  await expect(page.getByText('Chọn từ 2 đến 5 xã, phường để so sánh.')).toBeVisible()
  await page.goto(`/compare?communes=${a.commune_code},${b.commune_code}`)
  const table = page.getByRole('region', { name: 'Bảng so sánh chỉ tiêu' })
  await expect(table).toContainText(a.commune_name)
  await expect(table).toContainText(formatInteger(stats.population))
  await expect(page.getByRole('region', { name: 'Nhận xét' })).toBeVisible()
  await page.goto(`/compare?communes=${a.commune_code},${b.commune_code},${c.commune_code}`)
  await expect(page.getByRole('list', { name: 'Khu vực đã chọn' }).getByRole('listitem')).toHaveCount(3)
})

test('communes are added and removed from the selector', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  const [a, b, c, d, e] = overview.top_population
  await page.goto('/compare')
  const picker = page.getByLabel('Thêm xã, phường')
  await picker.selectOption({ label: a.commune_name })
  await picker.selectOption({ label: b.commune_name })
  await expect(page).toHaveURL(new RegExp(`communes=${a.commune_code}(,|%2C)${b.commune_code}`))
  await picker.selectOption({ label: c.commune_name })
  await picker.selectOption({ label: d.commune_name })
  await picker.selectOption({ label: e.commune_name })
  await expect(picker).toBeDisabled()
  await expect(page.getByRole('list', { name: 'Khu vực đã chọn' }).getByRole('listitem')).toHaveCount(5)
  await page.getByRole('button', { name: `Bỏ ${e.commune_name}` }).click()
  await expect(picker).toBeEnabled()
  await page.getByRole('button', { name: 'Bỏ chọn tất cả' }).click()
  await expect(page.getByText('Chọn từ 2 đến 5 xã, phường để so sánh.')).toBeVisible()
})

test('the indicator table exports a CSV', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  const [a, b] = overview.top_population
  await page.goto(`/compare?communes=${a.commune_code},${b.commune_code}`)
  const download = page.waitForEvent('download')
  await page.getByRole('region', { name: 'Bảng so sánh chỉ tiêu' }).getByRole('button', { name: 'Xuất CSV' }).click()
  expect((await download).suggestedFilename()).toBe('so-sanh-khu-vuc.csv')
})

test('a bad commune code in the link is ignored', async ({ page, watch }) => {
  await page.goto('/compare?communes=abc,123')
  await expect(page.getByText('Chọn từ 2 đến 5 xã, phường để so sánh.')).toBeVisible()
})

test('the multi-metric and map views compare the same communes', async ({ page, request, watch }) => {
  const overview = await getJson<Overview>(request, '/analytics/overview')
  const [a, b, c] = overview.top_population
  await page.goto(`/compare?communes=${a.commune_code},${b.commune_code},${c.commune_code}&view=metrics`)
  await expect(page.getByRole('region', { name: 'Hồ sơ chỉ tiêu' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Chênh lệch so với trung bình nhóm' })).toBeVisible()
  await page.getByRole('tab', { name: 'Bản đồ' }).click()
  await expect(page.getByRole('region', { name: 'Bản đồ so sánh' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Xếp theo dân số' })).toContainText(a.commune_name)
})
