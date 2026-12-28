import { API_BASE, expect, fulfillJson, getJson, openDrawer, test, waitForMap } from './helpers'

const A = '10.95000,106.85000'
const B = '10.93000,107.24000'

test('directions match the API and can be swapped', async ({ page, request, watch }) => {
  const answer = await request.post(`${API_BASE}/spatial/route`, { data: { start: { lat: 10.95, lng: 106.85 }, end: { lat: 10.93, lng: 107.24 }, mode: 'motorbike' } })
  const route = (await answer.json()) as { distance_m: number; steps: unknown[] }
  await page.goto(`/map?tool=route&a=${A}&b=${B}`)
  await waitForMap(page)
  const result = page.getByRole('region', { name: 'Kết quả đường đi' })
  await expect(result).toContainText(`${(Math.round(route.distance_m / 100) / 10).toLocaleString('vi-VN')} km`, { timeout: 15000 })
  await expect(result.getByRole('listitem')).toHaveCount(route.steps.length)
  await expect(page.getByTestId('map').first()).toHaveAttribute('data-route', /^[1-9]\d+/)
  await page.getByRole('button', { name: 'Đổi chiều' }).click()
  await expect.poll(() => new URL(page.url()).searchParams.get('a')).toBe(B)
  expect(new URL(page.url()).searchParams.get('b')).toBe(A)
})

test('the two halves of the province and a place off the road are joined', async ({ page, watch }) => {
  await page.goto(`/map?tool=route&a=${A}&b=11.53500,106.88300`)
  await waitForMap(page)
  const map = page.getByTestId('map')
  await expect(map).toHaveAttribute('data-route', /^[1-9]/, { timeout: 20000 })
  await expect(map).toHaveAttribute('data-access-b', '2')
  await expect(page.getByRole('complementary', { name: 'Chỉ đường' }).getByRole('alert')).toHaveCount(0)
})

test('the directions can be cleared point by point and all at once', async ({ page, watch }) => {
  await page.goto(`/map?tool=route&a=${A}&b=${B}`)
  await waitForMap(page)
  const map = page.getByTestId('map')
  const tool = page.getByRole('complementary', { name: 'Chỉ đường' })
  await expect(map).toHaveAttribute('data-route', /^[1-9]/, { timeout: 15000 })
  await tool.getByRole('button', { name: 'Xóa vị trí b' }).click()
  await expect(map).toHaveAttribute('data-route', '0')
  await expect(tool.getByRole('button', { name: 'Điểm đến B' })).toHaveAttribute('aria-pressed', 'true')
  expect(new URL(page.url()).searchParams.get('a')).toBe(A)
  await tool.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(tool.getByRole('button', { name: 'Điểm đi A' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => new URL(page.url()).searchParams.get('a')).toBeNull()
  expect(new URL(page.url()).searchParams.get('tool')).toBe('route')
})

test('a site is placed by searching its name', async ({ page, watch }) => {
  await page.goto('/map?tool=sites')
  await waitForMap(page)
  await page.getByRole('combobox', { name: 'Tìm vị trí A' }).fill('Amata')
  await page.getByRole('listbox').getByRole('option').first().click()
  await expect(page).toHaveURL(/tool=sites.*a=1\d\.\d+/)
  await expect(page.getByRole('button', { name: 'Đặt vị trí B' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Vị trí A', exact: true })).toContainText('Gần ')
})

test('suggested places match the API and lead to the comparison', async ({ page, request, watch }) => {
  const data = await getJson<{ sites: { road_name: string | null; score: number }[] }>(request, '/communes/26041/suggestions?group=pharmacy')
  await page.goto('/map?tool=suggest&commune=26041&group=pharmacy')
  await waitForMap(page)
  await openDrawer(page)
  const table = page.getByRole('region', { name: /^Nơi nên đến xem trước ở/ })
  await expect(table.locator('tbody tr')).toHaveCount(data.sites.length, { timeout: 15000 })
  await expect(table).toContainText(data.sites[0].road_name ?? 'Chưa có tên')
  await table.getByRole('link', { name: 'Dùng gợi ý 1 làm vị trí A' }).click()
  await expect(page).toHaveURL(/tool=sites/)
  await expect(page).toHaveURL(/a=/)
})

test('a plan is saved, renamed, reopened and deleted', async ({ page, watch }) => {
  await page.goto(`/map?tool=plans&a=${A}&b=${B}&r=5`)
  await waitForMap(page)
  await page.getByLabel('Tên phương án').fill('Quán số 1')
  await page.getByRole('button', { name: 'Lưu phương án hiện tại' }).click()
  await page.goto('/map?tool=plans')
  await waitForMap(page)
  const list = page.getByRole('list', { name: 'Phương án đã lưu' })
  await expect(list).toContainText('Quán số 1')
  page.once('dialog', (dialog) => dialog.accept('Quán số 2'))
  await list.getByRole('button', { name: 'Đổi tên' }).click()
  await expect(list).toContainText('Quán số 2')
  await list.getByRole('link', { name: 'Mở' }).click()
  await expect(page).toHaveURL(/tool=sites/)
  expect(new URL(page.url()).searchParams.get('r')).toBe('5')
  await page.goto('/map?tool=plans')
  await waitForMap(page)
  page.once('dialog', (dialog) => dialog.dismiss())
  await list.getByRole('button', { name: 'Xóa Quán số 2' }).click()
  await expect(list).toContainText('Quán số 2')
  page.once('dialog', (dialog) => dialog.accept())
  await list.getByRole('button', { name: 'Xóa Quán số 2' }).click()
  await expect(page.getByText('Chưa có phương án nào.')).toBeVisible()
})

test('damaged saved plans do not break the page', async ({ page, watch }) => {
  await page.addInitScript(() => localStorage.setItem('site-plans', '[null, {"id": 1}, '))
  await page.goto('/map?tool=plans')
  await waitForMap(page)
  await expect(page.getByText('Chưa có phương án nào.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu phương án hiện tại' })).toBeDisabled()
})

test('the customer group changes the ranking request', async ({ page, request, watch }) => {
  const gap = (await (await request.post(`${API_BASE}/spatial/market-gap`, { data: { target_groups: ['grocery'], customer: 'worker' } })).json()) as { rows: { commune_name: string }[] }
  await page.goto('/map?tool=gap')
  await waitForMap(page)
  await page.getByLabel('Khách chính').selectOption('worker')
  await page.getByRole('checkbox', { name: /Tạp hóa, siêu thị/ }).check()
  await page.getByRole('button', { name: 'Tính khoảng trống' }).click()
  await openDrawer(page)
  const table = page.getByRole('region', { name: 'Xếp hạng xã, phường' })
  await expect(table.getByRole('row').nth(1)).toContainText(gap.rows[0].commune_name)
  await expect(table.getByRole('columnheader', { name: /Doanh nghiệp\/km²/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Xuất báo cáo' })).toHaveAttribute('href', /c=worker/)
})

test('the grid filters hide cells', async ({ page, request, watch }) => {
  const grid = await getJson<{ cells: { existing_500m: number; school_m: number }[] }>(request, '/communes/26041/grid?group=grocery')
  const expected = grid.cells.filter((cell) => cell.existing_500m <= 5 && cell.school_m <= 200).length
  await page.goto('/map?tool=grid')
  await waitForMap(page)
  await page.getByLabel('Cùng loại trong 500 m').selectOption('5')
  await page.getByLabel('Cách điểm giáo dục').selectOption('200')
  await expect(page.getByRole('status').filter({ hasText: / ô$/ })).toHaveText(`${expected}/${grid.cells.length} ô`)
  await expect(page.getByTestId('map').first()).toHaveAttribute('data-grid-features', String(expected))
})

test('a commune is compared with the province median', async ({ page, request, watch }) => {
  const profile = await getJson<{ medians: { population: number } }>(request, '/communes/26041/statistics')
  await page.goto('/map?commune=26041')
  await page.getByRole('tab', { name: 'So với tỉnh' }).click()
  await expect(page.getByRole('row', { name: /^Dân số/ })).toContainText(Math.round(profile.medians.population).toLocaleString('vi-VN'))
})

test('the measuring tool adds, removes and closes', async ({ page, watch }) => {
  await page.goto('/map')
  await waitForMap(page)
  await page.getByRole('toolbar', { name: 'Công cụ bản đồ' }).getByRole('button', { name: 'Đo khoảng cách' }).click()
  const box = (await page.getByTestId('map').boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.click(x, y)
  await page.waitForTimeout(400)
  await page.mouse.click(x + 80, y + 40)
  const panel = page.getByRole('region', { name: 'Đo khoảng cách' })
  await expect(panel.getByRole('status')).toContainText(/km đường thẳng, 2 điểm/)
  await expect(page.getByTestId('map')).toHaveAttribute('data-measure', '2')
  expect(page.url()).not.toContain('commune=')
  await panel.getByRole('button', { name: 'Bỏ điểm cuối' }).click()
  await expect(panel.getByRole('status')).toContainText('Bấm lên bản đồ')
  await panel.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(page.getByTestId('map')).not.toHaveAttribute('data-measure', '2')
  await panel.getByRole('button', { name: 'Đóng' }).click()
  await expect(panel).toHaveCount(0)
  await page.mouse.click(x, y)
  await expect(page).toHaveURL(/commune=/)
})

test('the page data still shows when WeMap is down', async ({ page, watch }) => {
  watch.allowed.push(/apis\.wemap\.asia/)
  await page.route('**/apis.wemap.asia/**', (route) => fulfillJson(route, {}, 503))
  await page.goto(`/map?tool=route&a=${A}&b=${B}`)
  await waitForMap(page)
  await expect(page.getByText(/Đang dùng nền trống/)).toBeVisible()
  await expect(page.getByTestId('map')).toHaveAttribute('data-route', /^[1-9]/, { timeout: 15000 })
})

test('the report carries the directions and the customer group', async ({ page, watch }) => {
  await page.goto(`/report?a=${A}&b=${B}&r=3&groups=cafe&c=worker`)
  await expect(page.getByRole('region', { name: 'Đường đi từ A đến B bằng xe máy' })).toContainText('Các đường chính', { timeout: 20000 })
  await expect(page.getByText(/Khách chính: người đi làm/)).toBeVisible()
})
