import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test as base, type APIRequestContext, type Page, type Route } from '@playwright/test'

export const API_BASE = 'http://localhost:8010/api/v1'

export interface Watch {
  pageErrors: string[]
  failedResponses: string[]
  allowed: RegExp[]
}

function jwtSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET
  const line = readFileSync(new URL('../../backend/.env', import.meta.url), 'utf-8')
    .split(/\r?\n/)
    .find((entry) => entry.startsWith('JWT_SECRET='))
  const secret = line?.slice('JWT_SECRET='.length).trim()
  if (!secret) throw new Error('JWT_SECRET is not set in the environment or backend/.env')
  return secret
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

export function signInToken(email = 'e2e@example.com'): string {
  const head = encode({ alg: 'HS256', typ: 'JWT' })
  const body = encode({ sub: '0', email, name: 'E2E User', picture: null, exp: Math.floor(Date.now() / 1000) + 3600 })
  const signature = createHmac('sha256', jwtSecret()).update(`${head}.${body}`).digest('base64url')
  return `${head}.${body}.${signature}`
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

export const test = base.extend<{ watch: Watch; signedIn: boolean }>({
  signedIn: [true, { option: true }],
  page: async ({ page, signedIn }, use) => {
    await page.route('**/apis.wemap.asia/**', (route) => fulfillJson(route, BLANK_STYLE))
    if (signedIn) {
      const token = signInToken()
      await page.addInitScript((value) => localStorage.setItem('viwhi_token', value), token)
    }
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
