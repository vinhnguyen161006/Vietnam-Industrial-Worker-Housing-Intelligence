import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test'

export const API_BASE = 'http://localhost:8010/api/v1'

export interface Watch {
  pageErrors: string[]
  failedResponses: string[]
  allowed: RegExp[]
}

export const test = base.extend<{ watch: Watch }>({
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
