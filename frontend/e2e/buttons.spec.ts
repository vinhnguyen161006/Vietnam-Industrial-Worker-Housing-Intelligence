import { expect, test } from './helpers'

const PAGES = ['/', '/map', '/population', '/explorer', '/provinces/01', '/decision-support']

for (const path of PAGES) {
  test(`every enabled button on ${path} can be clicked without errors`, async ({ page, watch }) => {
    test.setTimeout(180_000)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const names = await page.locator('main button:visible:enabled').allInnerTexts()
    const labels = [...new Set(names.map((name) => name.trim()).filter((name) => name.length > 0))]
    for (const label of labels) {
      const button = page.locator('main').getByRole('button', { name: label, exact: true }).first()
      if (!(await button.isVisible()) || !(await button.isEnabled())) continue
      await button.click()
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    }
  })
}
