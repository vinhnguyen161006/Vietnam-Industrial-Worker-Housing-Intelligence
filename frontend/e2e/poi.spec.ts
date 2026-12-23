import { expect, formatInteger, getJson, test } from './helpers'

interface Poi {
  total: number
  groups: { code: string; count: number }[]
  matrix: { commune_code: string; commune_name: string; total: number }[]
}

test('the KPIs match the API and the table lists every commune', async ({ page, request, watch }) => {
  const data = await getJson<Poi>(request, '/analytics/poi')
  await page.goto('/analytics/poi')
  await expect(page.getByRole('region', { name: 'Tổng điểm quan tâm' })).toContainText(formatInteger(data.total))
  await page.getByRole('tab', { name: 'Danh sách' }).click()
  await expect(page.getByRole('region', { name: 'Điểm quan tâm theo xã, phường' })).toContainText(`1–10 / ${data.matrix.length}`)
})

test('the group filter narrows every figure', async ({ page, request, watch }) => {
  const data = await getJson<Poi>(request, '/analytics/poi?group=education')
  await page.goto('/analytics/poi')
  await page.getByRole('combobox', { name: /^Nhóm/ }).selectOption('education')
  await expect(page).toHaveURL(/group=education/)
  await expect(page.getByRole('region', { name: 'Tổng điểm quan tâm' })).toContainText(formatInteger(data.total))
  await page.getByRole('tab', { name: 'Bản đồ' }).click()
  await expect(page.getByTestId('map')).toHaveAttribute('data-pois-features', String(data.total))
})

test('the group in the URL is applied on load and reset clears it', async ({ page, request, watch }) => {
  const all = await getJson<{ total: number }>(request, '/analytics/poi')
  await page.goto('/analytics/poi?group=healthcare')
  await expect(page.getByRole('combobox', { name: /^Nhóm/ })).toHaveValue('healthcare')
  await page.getByRole('button', { name: 'Đặt lại bộ lọc' }).click()
  await expect(page.getByRole('region', { name: 'Tổng điểm quan tâm' })).toContainText(formatInteger(all.total))
})

test('the directory searches by name and links to the map', async ({ page, watch }) => {
  await page.goto('/analytics/poi?view=list')
  await page.getByLabel('Tìm theo tên').fill('trường')
  await expect(page).toHaveURL(/q=/)
  const directory = page.getByRole('region', { name: 'Danh sách điểm quan tâm' })
  await expect(directory.getByRole('row').nth(1)).toBeVisible()
  await directory.getByRole('button', { name: 'Xem trên bản đồ' }).first().click()
  await expect(page).toHaveURL(/\/map\?poi=\d+/)
})

test('a name with no match shows an empty list', async ({ page, watch }) => {
  await page.goto('/analytics/poi?view=list&q=zzzzqqqq')
  await expect(page.getByRole('region', { name: 'Danh sách điểm quan tâm' }).getByText('Không có bản ghi nào')).toBeVisible()
})

test('the structure and coverage views answer their questions', async ({ page, watch }) => {
  await page.goto('/analytics/poi?view=structure')
  await expect(page.getByRole('region', { name: 'Cơ cấu theo nhóm' })).toBeVisible()
  await page.getByRole('tab', { name: 'Độ phủ' }).click()
  await expect(page.getByRole('region', { name: 'Ít tiện ích nhất' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Mức phục vụ theo nhóm' })).toBeVisible()
})
