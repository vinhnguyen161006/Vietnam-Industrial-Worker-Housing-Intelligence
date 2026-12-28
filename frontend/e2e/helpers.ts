import { expect, test as base, type APIRequestContext, type Page, type Route } from '@playwright/test'

export const API_BASE = 'http://localhost:8010/api/v1'

export interface Watch {
  pageErrors: string[]
  failedResponses: string[]
  allowed: RegExp[]
}

export function fulfillJson(route: Route, body: object, status = 200) {
  return route.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*' } })
}

const BLANK_STYLE = {
  version: 8,
  name: 'e2e-blank',
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eef1f5' } }],
}

export const test = base.extend<{ watch: Watch }>({
  page: async ({ page }, use) => {
    await page.route('**/apis.wemap.asia/**', (route) => fulfillJson(route, BLANK_STYLE))
    await use(page)
  },
  watch: async ({ page }, use) => {
    const watch: Watch = { pageErrors: [], failedResponses: [], allowed: [] }
    page.on('pageerror', (error) => watch.pageErrors.push(error.message))
    page.on('response', (response) => {
      const url = response.url()
      if (response.status() >= 400 && !url.includes('favicon')) {
        watch.failedResponses.push(`${response.status()} ${url}`)
      }
    })
    await use(watch)
    expect(watch.pageErrors, 'uncaught page errors').toEqual([])
    const unexpected = watch.failedResponses.filter((line) => !watch.allowed.some((pattern) => pattern.test(line)))
    expect(unexpected, 'unexpected failed responses').toEqual([])
  },
})

export { expect }

export async function getJson<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(`${API_BASE}${path}`)
  expect(response.ok(), `GET ${path} should succeed`).toBeTruthy()
  return (await response.json()) as T
}

const integerFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })

export function formatInteger(value: number): string {
  return integerFormat.format(value)
}

export async function expectHeading(page: Page, title: string) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
}

export const SERVICE_DOWN = JSON.stringify({
  error: { code: 'database_unavailable', message: 'The database is not reachable', details: null },
})

export async function waitForMap(page: Page) {
  await expect(page.getByTestId('map').first()).toHaveAttribute('data-ready', 'true', { timeout: 20000 })
}

export interface Overview {
  kpis: { population: number | null; communes: number; pois: number; companies: number; road_km: number; area_km2: number }
  top_population: { commune_code: string; commune_name: string; value: number }[]
  poi_groups: { code: string; count: number }[]
  industries: { code: string; count: number }[]
  insights: { key: string; link: string }[]
}

export async function openDrawer(page: Page) {
  await page.getByRole('button', { name: 'Mở bảng và biểu đồ' }).click({ timeout: 15000 })
}

export async function chooseAnalysis(page: Page, name: string) {
  const toolbar = page.getByRole('toolbar', { name: 'Công cụ bản đồ' })
  await toolbar.getByRole('button', { name: 'Phân tích' }).click()
  await toolbar.getByRole('group', { name: 'Công cụ phân tích' }).getByRole('button', { name, exact: true }).click()
}
