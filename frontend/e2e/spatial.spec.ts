import { API_BASE, chooseAnalysis, expect, formatInteger, getJson, openDrawer, test, waitForMap } from './helpers'

interface Park {
  items: { park_code: string; name: string }[]
}

interface Buffer {
  poi_total: number
  company_total: number
  estimated_population: number | null
}

test('the buffer around a park matches the API and grows with the radius', async ({ page, request, watch }) => {
  const parks = await getJson<Park>(request, '/parks?province=75&page_size=100')
  const park = parks.items[0]
  const post = async (radius: number) =>
    (await (await request.post(`${API_BASE}/spatial/buffer`, { data: { center: { park_code: park.park_code }, radius_km: radius } })).json()) as Buffer
  const small = await post(1)
  const large = await post(5)
  expect(large.poi_total).toBeGreaterThanOrEqual(small.poi_total)

  await page.goto('/map?tool=reach')
  await waitForMap(page)
  await page.getByLabel('Hoặc chọn khu công nghiệp').selectOption(park.park_code)
  await page.getByRole('button', { name: '1 km', exact: true }).click()
  const result = page.getByRole('region', { name: 'Kết quả quanh điểm' })
  await expect(result).toContainText(formatInteger(small.poi_total))
  await page.getByRole('button', { name: '5 km', exact: true }).click()
  await expect(result).toContainText(formatInteger(large.poi_total))
  await expect(page.getByTestId('map')).toHaveAttribute('data-buffer-features', String(Math.min(large.poi_total, 1000) + Math.min(large.company_total, 1000)))
  await openDrawer(page)
  for (const title of ['Theo nhóm điểm quan tâm', 'Theo ngành doanh nghiệp', 'Số điểm theo khoảng cách', 'Phủ lên xã, phường', 'Xã, phường trong vùng đệm']) {
    await expect(page.getByRole('region', { name: title, exact: true })).toBeVisible()
  }
})

test('the buffer asks for a centre first', async ({ page, watch }) => {
  await page.goto('/map?tool=reach')
  await waitForMap(page)
  await expect(page.getByText('Bấm lên bản đồ hoặc tìm theo tên.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mở bảng và biểu đồ' })).toHaveCount(0)
})

test('the density tool follows the metric', async ({ page, request, watch }) => {
  await page.goto('/map')
  await waitForMap(page)
  await chooseAnalysis(page, 'Mật độ')
  const tool = page.getByRole('complementary', { name: 'Mật độ' })
  await tool.getByRole('button', { name: 'Điểm quan tâm' }).click()
  await expect(tool.getByLabel('Nhóm')).toBeVisible()
  await expect(tool.getByRole('figure', { name: 'Chú giải' })).toContainText('điểm/km²')
  await tool.getByRole('button', { name: 'Doanh nghiệp' }).click()
  await expect(tool.getByLabel('Ngành')).toBeVisible()
  await openDrawer(page)
  for (const title of ['Mật độ cao nhất', 'Phân phối mật độ', 'Mật độ theo xã, phường']) await expect(page.getByRole('region', { name: title, exact: true })).toBeVisible()
})

test('the market gap ranks communes and normalises the weights', async ({ page, watch }) => {
  await page.goto('/map?tool=gap')
  await waitForMap(page)
  const run = page.getByRole('button', { name: 'Tính khoảng trống' })
  await expect(run).toBeDisabled()
  await page.getByRole('group', { name: 'Loại điểm cần mở' }).getByRole('checkbox').first().check()
  await expect(run).toBeEnabled()
  await run.click()
  await openDrawer(page)
  const table = page.getByRole('region', { name: 'Xếp hạng xã, phường' })
  await expect(table).toBeVisible()
  await expect(table.getByRole('row').nth(1)).toContainText('1')
})

interface Gap {
  rows: { commune_name: string; score: number; top5_count: number; scenarios: number }[]
  insufficient: { commune_name: string; poi_total: number }[]
}

test('the market gap explains a rank, sets thin data aside and shows the validation', async ({ page, request, watch }) => {
  const gap = (await (await request.post(`${API_BASE}/spatial/market-gap`, { data: { target_groups: ['grocery'] } })).json()) as Gap
  await page.goto('/map?tool=gap')
  await waitForMap(page)
  await page.getByRole('checkbox', { name: /Tạp hóa, siêu thị/ }).check()
  await page.getByRole('button', { name: 'Tính khoảng trống' }).click()
  await openDrawer(page)

  const first = page.getByRole('region', { name: 'Xếp hạng xã, phường' }).getByRole('row').nth(1)
  await expect(first).toContainText(`${gap.rows[0].top5_count}/${gap.rows[0].scenarios}`)
  await first.getByRole('button', { name: `Vì sao ${gap.rows[0].commune_name}?` }).focus()
  await page.keyboard.press('Enter')
  const why = page.getByRole('region', { name: `Vì sao ${gap.rows[0].commune_name} hạng 1` })
  await expect(why).toBeVisible()
  const parts = await why.locator('[data-contribution]').evaluateAll((nodes) => nodes.map((node) => Number(node.getAttribute('data-contribution'))))
  expect(Math.abs(parts.reduce((sum, value) => sum + value, 0) - gap.rows[0].score)).toBeLessThan(0.1)

  const aside = page.getByRole('region', { name: 'Chưa đủ dữ liệu để xếp hạng' })
  await expect(aside).toContainText(`${gap.insufficient.length} xã, phường`)
  await expect(aside).toContainText(gap.insufficient[0].commune_name)
  await expect(page.getByRole('region', { name: 'Mô hình khớp thực tế đến đâu?' })).toBeVisible()
  await expect(page.getByText(/Mô hình (thua|không thua) mốc dân số/)).toBeVisible()
})

test('the market gap rejects weights that sum to zero without calling the API', async ({ page, watch }) => {
  await page.goto('/map?tool=gap')
  await waitForMap(page)
  await page.getByRole('group', { name: 'Loại điểm cần mở' }).getByRole('checkbox').first().check()
  for (const name of ['Dân số (mật độ)', 'Khả năng tiếp cận (đường)', 'Cạnh tranh thấp']) {
    await page.getByLabel(name).fill('0')
  }
  await expect(page.getByRole('button', { name: 'Tính khoảng trống' })).toBeDisabled()
})

test('a click on the map sets the buffer centre without any extra button', async ({ page, watch }) => {
  await page.goto('/map?tool=reach')
  await waitForMap(page)
  await expect(page.getByTestId('map')).toHaveAttribute('data-picking', 'true', { timeout: 20000 })
  const box = (await page.getByTestId('map').boundingBox())!
  const buffer = page.waitForRequest((request) => request.url().includes('/spatial/buffer'))
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await buffer
  await expect(page.getByRole('region', { name: 'Kết quả quanh điểm' })).toBeVisible()
})

test('a click on a commune in the density map shows its value', async ({ page, watch }) => {
  await page.goto('/map?tool=density')
  await waitForMap(page)
  const tool = page.getByRole('complementary', { name: 'Mật độ' })
  await expect(tool.getByRole('figure', { name: 'Chú giải' })).toBeVisible({ timeout: 20000 })
  const box = (await page.getByTestId('map').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(tool.getByRole('status')).toContainText('người/km²')
  await tool.getByRole('button', { name: 'Xem chi tiết xã, phường' }).click()
  await expect(page.getByRole('complementary', { name: 'Thông tin chi tiết' })).toBeVisible()
})

for (const [view, tool] of [['', 'reach'], ['buffer', 'reach'], ['isochrone', 'reach'], ['density', 'density'], ['gap', 'gap'], ['suggest', 'suggest'], ['sites', 'sites'], ['route', 'route'], ['grid', 'grid'], ['checklist', 'checklist'], ['plans', 'plans']]) {
  test(`an old link to the ${view || 'default'} view opens the map tool`, async ({ page, watch }) => {
    await page.goto(`/spatial-analysis?a=10.95000,106.85000&mode=walk${view && `&view=${view}`}`)
    await expect(page).toHaveURL(/\/map\?/)
    const params = new URL(page.url()).searchParams
    expect([params.get('tool'), params.get('a'), params.get('travel'), params.get('mode')]).toEqual([tool, '10.95000,106.85000', 'walk', null])
    expect(params.get('by')).toBe(view === 'isochrone' ? 'time' : null)
    await expect(page.locator('[data-testid="map"] aside')).toBeVisible({ timeout: 20000 })
  })
}
