import { expect, getJson, test } from './helpers'

interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

interface Row {
  province_code: string
  province_name: string
  population_density: number
}

test('search finds a province ignoring accents', async ({ page, watch }) => {
  await page.goto('/explorer')
  await page.getByPlaceholder('Name or code, accents optional').fill('ha noi')
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Hà Nội')
})

test('unit filter returns exactly the cities the API reports', async ({ page, request, watch }) => {
  const cities = await getJson<Page<Row>>(request, '/population?unit_type=city&page_size=100')
  await page.goto('/explorer')
  await page.getByLabel('Unit type').selectOption('city')
  await expect(page.locator('tbody tr')).toHaveCount(cities.total)
})

test('sorting by density puts the highest density province first and toggles direction', async ({
  page,
  request,
  watch,
}) => {
  const ranked = await getJson<Page<Row>>(request, '/population?sort_by=population_density&order=desc&page_size=100')
  await page.goto('/explorer')
  const header = page.getByRole('button', { name: /Density/ })
  await header.click()
  await expect(page.locator('tbody tr').first()).toContainText(ranked.items[0].province_name)
  await expect(page.locator('th[aria-sort="descending"]')).toHaveCount(1)
  await header.click()
  await expect(page.locator('th[aria-sort="ascending"]')).toHaveCount(1)
})

test('pagination moves between pages and changes page size', async ({ page, request, watch }) => {
  const firstPage = await getJson<Page<Row>>(request, '/population?page_size=10')
  const pages = Math.ceil(firstPage.total / 10)
  await page.goto('/explorer')
  await page.getByLabel('Rows per page').selectOption('10')
  await expect(page.locator('tbody tr')).toHaveCount(10)
  await expect(page.getByText(`Page 1 of ${pages}`)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText(`Page 2 of ${pages}`)).toBeVisible()
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.getByText(`Page 1 of ${pages}`)).toBeVisible()
})

test('a row opens its province and going back keeps the filters', async ({ page, watch }) => {
  await page.goto('/explorer?unit=city')
  await page.locator('tbody a', { hasText: 'Hà Nội' }).click()
  await expect(page).toHaveURL(/\/provinces\/01$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Hà Nội' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/unit=city/)
  await expect(page.getByLabel('Unit type')).toHaveValue('city')
})
