import { expect, fulfillJson, getJson, test } from './helpers'

interface Market {
  communes: number
  poi_total: number
  companies: number
  parks: number
  population: number | null
}

interface CommuneMarket {
  commune_code: string
  commune_name: string
  poi_total: number
  companies: number
}

interface Collection {
  features: { properties: Record<string, string | number | null> }[]
}

test('the map canvas becomes ready on Đồng Nai', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true')
  await expect(page.getByRole('complementary', { name: 'Thông tin' }).getByRole('heading', { name: 'Đồng Nai' })).toBeVisible()
  expect(new URL(page.url()).searchParams.get('province')).toBeNull()
})

test('an invalid token shows a Vietnamese error panel', async ({ page, watch }) => {
  watch.allowed.push(/apis\.wemap\.asia/)
  await page.route('**/apis.wemap.asia/**', (route) => fulfillJson(route, {}, 401))
  await page.goto('/')
  await expect(page.getByText('Không tải được bản đồ nền')).toBeVisible()
})

test('all 95 communes and wards render', async ({ page, request, watch }) => {
  const summary = await getJson<Market>(request, '/market/summary')
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-communes-features', String(summary.communes))
})

test('the road tile layer loads and toggles', async ({ page, watch }) => {
  await page.goto('/')
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-roads-source', 'loaded')
  await page.getByRole('checkbox', { name: 'Đường phố, ngõ hẻm' }).click()
  await expect(map).toHaveAttribute('data-roads-source', 'removed')
  await expect(page).toHaveURL(/overlays=pois%2Ccompanies%2Cparks/)
})

test('points of interest, companies and parks match the API', async ({ page, request, watch }) => {
  const summary = await getJson<Market>(request, '/market/summary')
  const parks = await getJson<Collection>(request, '/geojson/parks?province=75')
  await page.goto('/')
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-pois-features', String(summary.poi_total))
  await expect(map).toHaveAttribute('data-companies-features', String(summary.companies))
  await expect(map).toHaveAttribute('data-parks-features', String(parks.features.length))
  await page.getByRole('checkbox', { name: 'Công ty' }).click()
  await expect(map).toHaveAttribute('data-companies-features', '0')
})

test('the point of interest category filter changes the feature count', async ({ page, request, watch }) => {
  const health = await getJson<Collection>(request, '/geojson/pois?category=health')
  await page.goto('/?categories=health')
  await expect(page.getByTestId('map')).toHaveAttribute('data-pois-features', String(health.features.length))
  await page.getByRole('checkbox', { name: 'Giáo dục' }).click()
  const education = await getJson<Collection>(request, '/geojson/pois?category=education')
  await expect(page.getByTestId('map')).toHaveAttribute('data-pois-features', String(health.features.length + education.features.length))
})

test('a commune opens its market profile and can be closed', async ({ page, request, watch }) => {
  const list = await getJson<{ items: { commune_code: string }[] }>(request, '/communes?province=75&page_size=1')
  const code = list.items[0].commune_code
  const profile = await getJson<CommuneMarket>(request, `/communes/${code}/market`)
  await page.goto(`/?commune=${code}`)
  const panel = page.getByRole('complementary', { name: 'Thông tin' })
  await expect(panel.getByRole('heading', { name: profile.commune_name })).toBeVisible()
  await expect(panel.getByText(String(profile.poi_total), { exact: true }).first()).toBeVisible()
  await panel.getByRole('button', { name: 'Đóng thông tin xã' }).click()
  await expect(panel.getByRole('heading', { name: 'Đồng Nai' })).toBeVisible()
  expect(new URL(page.url()).searchParams.get('commune')).toBeNull()
})

test('search without accents finds a commune and opens it on the map', async ({ page, request, watch }) => {
  const list = await getJson<{ items: { commune_code: string; commune_name: string }[] }>(request, '/communes?province=75&page_size=1')
  const target = list.items[0]
  const plain = target.commune_name.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  await page.goto('/')
  await page.getByRole('combobox').fill(plain)
  await page.getByRole('option', { name: new RegExp(target.commune_name) }).first().click()
  await expect(page).toHaveURL(new RegExp(`commune=${target.commune_code}`))
})

test('search only offers communes of Đồng Nai', async ({ page, request, watch }) => {
  const outside = await getJson<{ items: { commune_name: string; province_code: string }[] }>(request, '/communes?province=24&page_size=1')
  await page.goto('/')
  const search = page.getByRole('combobox')
  await search.fill(outside.items[0].commune_name)
  const requested = page.waitForRequest((request) => request.url().includes('/communes?') && request.url().includes('province=75'))
  await requested
})

test('the density and population radios change the url', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-communes-features', /\d+/)
  await page.getByRole('radio', { name: 'Dân số', exact: true }).click()
  await expect(page).toHaveURL(/layer=population/)
  await expect(page.getByRole('radio', { name: 'Dân số', exact: true })).toBeChecked()
  await page.getByRole('radio', { name: 'Mật độ dân số' }).click()
  await expect(page).not.toHaveURL(/layer=/)
})

test('the layer panel collapses and expands', async ({ page, watch }) => {
  await page.goto('/')
  const toggle = page.getByRole('region', { name: 'Lớp bản đồ' }).getByRole('button', { name: 'Lớp dữ liệu' })
  await toggle.click()
  await expect(page.getByRole('radio', { name: 'Mật độ dân số' })).toHaveCount(0)
  await toggle.click()
  await expect(page.getByRole('radio', { name: 'Mật độ dân số' })).toBeVisible()
})

test('a place search with no local match falls back to WeMap geocoding', async ({ page, watch }) => {
  await page.route('**/geocode-1/**', (route) =>
    fulfillJson(route, { features: [{ properties: { name: 'Điểm thử', label: 'Điểm thử, Đồng Nai' }, geometry: { type: 'Point', coordinates: [107.0, 10.95] } }] }),
  )
  await page.goto('/')
  await page.getByRole('combobox').fill('zzzzqx')
  await expect(page.getByText('Điểm thử').first()).toBeVisible()
})
