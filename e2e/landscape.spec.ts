// docs/ui.md, "Phones: landscape only": one test per acceptance criterion.
import { expect, type Locator, type Page, test } from '@playwright/test'

const PORTRAIT = { width: 390, height: 844 }
const LANDSCAPE = { width: 844, height: 390 }
const WIDE = { width: 1440, height: 900 }
// The full-screen prompt (the kit page also shows a sample of it, which doesn't count).
const rotateText = (page: Page) => page.getByTestId('rotate-prompt')
const doneButton = (page: Page) => page.getByRole('button', { name: 'Done', exact: true })
const header = (page: Page) => page.locator('main header')
const chatButton = (page: Page) => header(page).getByRole('button', { name: /^Chat/ })
const historyButton = (page: Page) => header(page).getByRole('button', { name: 'History' })
const table = (page: Page) => page.getByRole('region', { name: 'Table' })
const rack = (page: Page) => page.getByRole('region', { name: 'Your rack' })
const history = (page: Page) => page.getByRole('table', { name: 'History' })
const board = (page: Page) => page.getByRole('table', { name: 'Scoreboard' })
const boxOf = async (l: Locator) => (await l.boundingBox())!

async function open(page: Page, size: { width: number; height: number }, hash = '#game/mockup') {
  await page.setViewportSize(size)
  await page.goto(`play.html${hash}`)
}

test('AC-UI-1: portrait phones see only the rotate prompt', async ({ page }) => {
  await open(page, PORTRAIT)
  await expect(rotateText(page)).toContainText('Turn your phone sideways')
  await expect(doneButton(page)).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Table' })).toHaveCount(0)
})

test('AC-UI-2: rotating keeps the arrangement and the open view', async ({ page }) => {
  await open(page, LANDSCAPE)
  const blue11 = page.getByRole('button', { name: 'blue 11', exact: true })
  await blue11.click()
  await expect(blue11).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize(PORTRAIT)
  await expect(rotateText(page)).toContainText('Turn your phone sideways')
  await page.setViewportSize(LANDSCAPE)
  await expect(page.getByRole('button', { name: 'blue 11', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('group', { name: 'Set 6: 27' })).toBeVisible()

  for (const button of [chatButton(page), historyButton(page)]) {
    await button.click()
    await page.setViewportSize(PORTRAIT)
    await page.setViewportSize(LANDSCAPE)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
})

test('AC-UI-3: at 844 x 390 everything fits without scrolling the page', async ({ page }) => {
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

test('AC-UI-4: the table and rack are at least 700 wide, and 28 tiles fit the rack', async ({ page }) => {
  await open(page, LANDSCAPE)
  expect((await boxOf(table(page))).width).toBeGreaterThanOrEqual(700)
  expect((await boxOf(rack(page))).width).toBeGreaterThanOrEqual(700)
  // Pad the rack with copies of a tile up to 28 and see whether it would scroll.
  const hidden = await page.getByTestId('rack-scroll').evaluate((el) => {
    while (el.children.length < 28) el.append(el.children[0]!.cloneNode(true))
    return el.scrollHeight - el.clientHeight
  })
  expect(hidden).toBeLessThanOrEqual(0)
})

test('AC-UI-5: Draw & pass is stacked above Done, full width and 48 tall', async ({ page }) => {
  await open(page, LANDSCAPE)
  const draw = await boxOf(page.getByRole('button', { name: 'Draw & pass' }))
  const done = await boxOf(doneButton(page))
  const undo = await boxOf(page.getByRole('button', { name: 'Undo' }))
  const reset = await boxOf(page.getByRole('button', { name: 'Reset turn' }))
  expect(done.y).toBeGreaterThanOrEqual(draw.y + draw.height)
  expect(done.x).toBe(draw.x)
  expect(done.width).toBe(draw.width)
  for (const b of [draw, done]) {
    expect(b.height).toBeGreaterThanOrEqual(48)
    expect(b.width).toBeGreaterThanOrEqual(100)
  }
  expect(undo.y).toBe(reset.y)
  expect(undo.y + undo.height).toBeLessThanOrEqual(draw.y)
  expect(draw.x).toBeGreaterThanOrEqual((await boxOf(table(page))).x + 700)
})

test('AC-UI-6: chat and history open in place of the board, and back', async ({ page }) => {
  await open(page, LANDSCAPE)
  const chatBox = page.getByRole('textbox', { name: 'Chat message' })
  await expect(chatBox).toHaveCount(0)
  await expect(history(page)).toHaveCount(0)

  await chatButton(page).click()
  await expect(chatBox).toBeInViewport({ ratio: 1 })
  await expect(table(page)).toHaveCount(0)
  await expect(rack(page)).toHaveCount(0)
  await expect(doneButton(page)).toHaveCount(0)
  await expect(page.getByTestId('turn-pill')).toBeVisible()
  await expect(board(page)).toBeVisible()

  await historyButton(page).click()
  await expect(history(page)).toBeVisible()
  await expect(chatBox).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to game' }).click()
  await expect(table(page)).toBeVisible()

  await chatButton(page).click()
  await chatButton(page).click()
  await expect(table(page)).toBeVisible()
  // The arrangement is untouched by looking elsewhere.
  await expect(page.getByRole('group', { name: 'Set 6: 27' })).toBeVisible()
})

test('AC-UI-7: unread messages are counted on the Chat button until it is opened', async ({ page }) => {
  await open(page, LANDSCAPE)
  await expect(chatButton(page)).toContainText('4')
  await expect(chatButton(page)).toHaveAccessibleName('Chat, 4 unread')
  await chatButton(page).click()
  await chatButton(page).click()
  await expect(chatButton(page)).not.toContainText(/\d/)
})

test('AC-UI-8: tapping a turn in History shows the table then', async ({ page }) => {
  await open(page, LANDSCAPE)
  await historyButton(page).click()
  expect((await boxOf(history(page).getByRole('row').nth(2))).height).toBeGreaterThanOrEqual(36)
  await history(page).getByRole('row').nth(2).click()
  await expect(table(page)).toBeVisible()
  await expect(page.getByText('Table after turn 5')).toBeVisible()
  // The same turn again: still shown, not toggled off.
  await historyButton(page).click()
  await history(page).getByRole('row').nth(2).click()
  await expect(page.getByText('Table after turn 5')).toBeVisible()
  await page.getByRole('button', { name: /Back to now/ }).click()
  await expect(page.getByText('Table after turn 5')).toHaveCount(0)
})

test('AC-UI-9: the players column has a status badge and tiles left, no points column', async ({ page }) => {
  await open(page, LANDSCAPE)
  const maya = board(page).getByRole('row').filter({ hasText: 'Maya' })
  await expect(maya.getByRole('cell')).toHaveCount(2)
  await expect(maya.getByRole('cell').first().getByRole('img', { name: 'Up next' })).toBeVisible()
  await expect(maya.getByRole('cell').last()).toHaveText('9')
  await expect(board(page).getByRole('columnheader', { name: 'Points' })).toHaveCount(0)
  const cut = await board(page)
    .getByRole('button')
    .evaluateAll(
      (names) => names.filter((n) => n.lastElementChild!.scrollWidth > n.lastElementChild!.clientWidth).length,
    )
  expect(cut).toBe(0)
  await maya.click()
  await expect(page.getByText(/9 tiles left · 42 points played/)).toBeVisible()
})

test('AC-UI-10: tiles are at most 32 x 46 on phones', async ({ page }) => {
  await open(page, LANDSCAPE)
  const box = await page.getByRole('button', { name: 'blue 11', exact: true }).boundingBox()
  expect(box?.width).toBeLessThanOrEqual(32)
  expect(box?.height).toBeLessThanOrEqual(46)
})

test('AC-UI-11: wide screens have no view buttons and no rotate prompt', async ({ page }) => {
  await open(page, WIDE)
  await expect(chatButton(page)).toHaveCount(0)
  await expect(historyButton(page)).toHaveCount(0)
  expect((await boxOf(doneButton(page))).y).toBeGreaterThan((await boxOf(rack(page))).y)
  await expect(rotateText(page)).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'chat' })).toBeVisible()
  await open(page, { width: 1024, height: 1366 })
  await expect(rotateText(page)).toHaveCount(0)
})

test('AC-UI-12: join screens and the kit work in portrait', async ({ page }) => {
  for (const hash of ['#join/ask', '#kit']) {
    await open(page, PORTRAIT, hash)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(rotateText(page)).toHaveCount(0)
  }
})
