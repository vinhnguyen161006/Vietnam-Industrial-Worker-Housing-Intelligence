import { expect, formatInteger, getJson, test } from './helpers'

interface Dataset {
  id: string
  records: number
  sources: string[]
}

test('the catalog matches the API', async ({ page, request, watch }) => {
  const datasets = await getJson<Dataset[]>(request, '/datasets')
  await page.goto('/data-sources')
  const catalog = page.getByRole('region', { name: 'Danh mục dữ liệu' })
  await expect(catalog.getByRole('row')).toHaveCount(datasets.length + 1)
  for (const dataset of datasets) await expect(catalog).toContainText(formatInteger(dataset.records))
})

test('selecting a dataset shows its sources', async ({ page, request, watch }) => {
  const datasets = await getJson<Dataset[]>(request, '/datasets')
  const companies = datasets.find((dataset) => dataset.id === 'companies')
  await page.goto('/data-sources')
  await page.getByRole('region', { name: 'Danh mục dữ liệu' }).getByRole('row', { name: /Doanh nghiệp/ }).click()
  const detail = page.getByRole('region', { name: 'Chi tiết Doanh nghiệp' })
  for (const source of companies?.sources ?? []) await expect(detail).toContainText(source)
})

test('the selected dataset lists its sources', async ({ page, watch }) => {
  await page.goto('/data-sources')
  await expect(page.getByRole('region', { name: 'Chi tiết Điểm quan tâm' })).toContainText('OpenStreetMap')
})

const NOTES = /dự báo doanh thu|giả định của nhóm|chưa phải toàn bộ|thẩm định đầu tư|^Nguồn$/i
const PATHS = ['/map?commune=26041', '/map?tool=reach&a=10.95000,106.85000', '/analytics/business', '/map?tool=suggest', '/map?tool=grid', '/extension/housing', '/extension/scoring']

test('the data sources page holds the notes and warnings', async ({ page, watch }) => {
  await page.goto('/data-sources')
  await expect(page.getByRole('region', { name: 'Cách tính và giới hạn' })).toContainText('không phải dự báo doanh thu')
})

for (const path of PATHS) {
  test(`${path} shows no notes or source lines`, async ({ page, watch }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached({ timeout: 15000 })
    await page.waitForLoadState('networkidle')
    await expect(page.locator('main').getByText(NOTES)).toHaveCount(0)
  })
}
