// docs/ui.md, "Phones: landscape only": one test per acceptance criterion.
import { expect, type Page, test } from '@playwright/test'

const PORTRAIT = { width: 390, height: 844 }
const LANDSCAPE = { width: 844, height: 390 }
const WIDE = { width: 1440, height: 900 }
// The full-screen prompt (the kit page also shows a sample of it, which doesn't count).
const rotateText = (page: Page) => page.getByTestId('rotate-prompt')
const doneButton = (page: Page) => page.getByRole('button', { name: 'Done', exact: true })
const chatTab = (page: Page) => page.getByRole('tablist', { name: 'Game or chat' }).getByRole('tab', { name: /Chat/ })

async function open(page: Page, size: { width: number; height: number }, hash = '#game/mockup') {
  await page.setViewportSize(size)
  await page.goto(`play.html${hash}`)
}

test('1. portrait phones see only the rotate prompt', async ({ page }) => {
  await open(page, PORTRAIT)
  await expect(rotateText(page)).toContainText('Turn your phone sideways')
  await expect(doneButton(page)).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Table' })).toHaveCount(0)
})

test('2. rotating keeps the arrangement and the open tab', async ({ page }) => {
  await open(page, LANDSCAPE)
  const blue11 = page.getByRole('button', { name: 'blue 11', exact: true })
  await blue11.click()
  await expect(blue11).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize(PORTRAIT)
  await expect(rotateText(page)).toContainText('Turn your phone sideways')
  await page.setViewportSize(LANDSCAPE)
  await expect(page.getByRole('button', { name: 'blue 11', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('group', { name: 'Set 6: 27' })).toBeVisible()

  await chatTab(page).click()
  await page.setViewportSize(PORTRAIT)
  await page.setViewportSize(LANDSCAPE)
  await expect(chatTab(page)).toHaveAttribute('aria-selected', 'true')
})

test('3. at 844 x 390 everything fits without scrolling the page', async ({ page }) => {
  await open(page, LANDSCAPE)
  const targets = [
    page.locator('header'),
    page.getByRole('region', { name: 'Table' }),
    page.getByRole('region', { name: 'Your rack' }),
    page.getByRole('button', { name: 'Undo' }),
    page.getByRole('button', { name: 'Reset turn' }),
    page.getByRole('button', { name: 'Draw & pass' }),
    doneButton(page),
  ]
  for (const t of targets) await expect(t).toBeInViewport({ ratio: 1 })
  const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight)
  expect(scrolls).toBe(false)
})

test('4. chat is a separate tab with an unread count', async ({ page }) => {
  await open(page, LANDSCAPE)
  await expect(chatTab(page)).toContainText('4')
  await expect(page.getByRole('textbox', { name: 'Chat message' })).toHaveCount(0)
  await chatTab(page).click()
  await expect(page.getByRole('textbox', { name: 'Chat message' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Table' })).toBeHidden()
  await page.getByRole('tab', { name: 'Game' }).click()
  await expect(chatTab(page)).not.toContainText(/\d/)
})

test('5. the narrow sidebar shows players and history', async ({ page }) => {
  await open(page, LANDSCAPE)
  await expect(page.getByRole('table', { name: 'Scoreboard' })).toBeInViewport()
  await expect(page.getByRole('table', { name: 'History' })).toBeVisible()
})

test('6. tiles are at most 32 x 46 on phones', async ({ page }) => {
  await open(page, LANDSCAPE)
  const box = await page.getByRole('button', { name: 'blue 11', exact: true }).boundingBox()
  expect(box?.width).toBeLessThanOrEqual(32)
  expect(box?.height).toBeLessThanOrEqual(46)
})

test('7. wide screens have no rail and no rotate prompt', async ({ page }) => {
  await open(page, WIDE)
  await expect(page.getByRole('tablist', { name: 'Game or chat' })).toHaveCount(0)
  await expect(rotateText(page)).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'chat' })).toBeVisible()
  await open(page, { width: 1024, height: 1366 })
  await expect(rotateText(page)).toHaveCount(0)
})

test('8. join screens and the kit work in portrait', async ({ page }) => {
  for (const hash of ['#join/ask', '#kit']) {
    await open(page, PORTRAIT, hash)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(rotateText(page)).toHaveCount(0)
  }
})
