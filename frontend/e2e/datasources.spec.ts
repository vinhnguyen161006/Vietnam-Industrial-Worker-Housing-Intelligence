import { expect, formatInteger, getJson, test } from './helpers'

interface Dataset {
  id: string
  records: number
  sources: string[]
}

interface Quality {
  metrics: { key: string; value: number | null }[]
}

test('the catalog matches the API', async ({ page, request, watch }) => {
  const datasets = await getJson<Dataset[]>(request, '/datasets')
  await page.goto('/data-sources')
  const catalog = page.getByRole('region', { name: 'Danh mục dữ liệu' })
  await expect(catalog.getByRole('row')).toHaveCount(datasets.length + 1)
  for (const dataset of datasets) await expect(catalog).toContainText(formatInteger(dataset.records))
})

test('selecting a dataset shows its quality indicators and formulas', async ({ page, request, watch }) => {
  const quality = await getJson<Quality>(request, '/datasets/companies/quality')
  await page.goto('/data-sources')
  await page.getByRole('region', { name: 'Danh mục dữ liệu' }).getByRole('row', { name: /Doanh nghiệp/ }).click()
  const detail = page.getByRole('region', { name: 'Chi tiết Doanh nghiệp' })
  await expect(detail).toContainText('Số bản ghi trùng tên và cách nhau dưới 50 m')
  const completeness = quality.metrics.find((metric) => metric.key === 'completeness')
  await expect(detail).toContainText(`${((completeness?.value ?? 0) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`)
})

test('methodology and limits are listed', async ({ page, watch }) => {
  await page.goto('/data-sources')
  await expect(page.getByRole('region', { name: 'Phương pháp' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Giới hạn' })).toContainText('WorldPop')
})
