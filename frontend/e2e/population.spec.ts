import { expect, formatInteger, getJson, test } from './helpers'

interface Population {
  total_population: number
  units: number
  rows: { commune_code: string; commune_name: string; unit_type: string; density: number | null }[]
}

test('the KPIs and table match the API', async ({ page, request, watch }) => {
  const data = await getJson<Population>(request, '/analytics/population')
  await page.goto('/analytics/population')
  await expect(page.getByRole('region', { name: 'Tổng dân số' })).toContainText(formatInteger(data.total_population))
  await expect(page.getByRole('region', { name: 'Số xã, phường' })).toContainText(String(data.units))
  await page.getByRole('tab', { name: 'Xếp hạng' }).click()
  await expect(page).toHaveURL(/view=ranking/)
  await expect(page.getByRole('region', { name: 'Dân số theo xã, phường' })).toContainText(`1–10 / ${data.units}`)
})

test('the unit type filter narrows the results and reset restores them', async ({ page, request, watch }) => {
  const wards = await getJson<Population>(request, '/analytics/population?unit_type=ward')
  const all = await getJson<Population>(request, '/analytics/population')
  await page.goto('/analytics/population')
  await page.getByRole('combobox', { name: /^Loại đơn vị/ }).selectOption('ward')
  await expect(page).toHaveURL(/unit_type=ward/)
  await expect(page.getByRole('region', { name: 'Số xã, phường' })).toContainText(String(wards.units))
  await page.getByRole('button', { name: 'Đặt lại bộ lọc' }).click()
  await expect(page.getByRole('region', { name: 'Số xã, phường' })).toContainText(String(all.units))
})

test('a density filter with no match shows an empty message', async ({ page, watch }) => {
  await page.goto('/analytics/population?min_density=99999999')
  await expect(page.getByText('Không có xã, phường khớp bộ lọc')).toBeVisible()
})

test('an unknown year shows an error with a way back', async ({ page, watch }) => {
  watch.allowed.push(/404 .*\/analytics\/population/)
  await page.goto('/analytics/population?year=1999')
  await expect(page.getByText(/Không tải được dữ liệu dân số/)).toBeVisible()
})

test('the table sorts, searches and exports', async ({ page, request, watch }) => {
  const data = await getJson<Population>(request, '/analytics/population')
  await page.goto('/analytics/population?view=ranking')
  const table = page.getByRole('region', { name: 'Dân số theo xã, phường' })
  await table.getByRole('button', { name: 'Mật độ (≈ người/km²)' }).click()
  await table.getByRole('button', { name: 'Mật độ (≈ người/km²)' }).click()
  const densest = [...data.rows].sort((a, b) => (b.density ?? 0) - (a.density ?? 0))[0]
  await expect(table.getByRole('row').nth(1)).toContainText(densest.commune_name)
  await table.getByRole('searchbox').fill(data.rows[0].commune_name)
  await expect(table.getByRole('row').nth(1)).toContainText(data.rows[0].commune_name)
  const download = page.waitForEvent('download')
  await table.getByRole('button', { name: 'Xuất CSV' }).click()
  expect((await download).suggestedFilename()).toBe('dan-so-xa-phuong.csv')
})

test('the map card follows the selected row', async ({ page, request, watch }) => {
  const data = await getJson<Population>(request, '/analytics/population')
  await page.goto('/analytics/population?view=ranking')
  await page.getByRole('region', { name: 'Dân số theo xã, phường' }).getByRole('row').nth(1).click()
  await page.getByRole('tab', { name: 'Phân bố' }).click()
  await expect(page.getByRole('region', { name: 'Bản đồ dân số' }).getByRole('button', { name: 'Xem trên bản đồ' })).toBeVisible()
  expect(data.rows.length).toBeGreaterThan(0)
})

test('every view keeps the filters and shows its charts', async ({ page, watch }) => {
  await page.goto('/analytics/population?unit_type=ward')
  for (const [tab, region] of [['Phân bố', 'Nhóm mật độ'], ['Xếp hạng', 'Dân số theo xã, phường'], ['So sánh', 'Dân số và diện tích'], ['Tổng quan', 'Mức tập trung dân cư']]) {
    await page.getByRole('tab', { name: tab }).click()
    await expect(page.getByRole('region', { name: region })).toBeVisible()
    await expect(page).toHaveURL(/unit_type=ward/)
  }
})
