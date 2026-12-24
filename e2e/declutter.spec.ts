// docs/ui.md, "Less clutter": each criterion at phone landscape (the test bed), then on a wide screen.
import { expect, type Page, test } from '@playwright/test'

const SIZES = [
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'wide', width: 1440, height: 900 },
]

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto('play.html#game/mockup')
    })

    const table = (page: Page) => page.getByRole('region', { name: 'Table' })
    const header = (page: Page) => page.locator('main header')
    const rack = (page: Page) => page.getByRole('region', { name: 'Your rack' })

    test('AC-UI-17: only sets being built or invalid have labels', async ({ page }) => {
      await expect(table(page)).not.toContainText(/Run|Group/i)
      await expect(table(page).getByText('27', { exact: true })).toBeVisible()
      // Start an invalid set with the selected orange 8.
      await page.getByRole('button', { name: 'New set' }).click()
      await expect(table(page).getByText('Not a set')).toBeVisible()
    })

    test('AC-UI-18: one status chip, no "Synced" text', async ({ page }) => {
      await expect(header(page)).not.toContainText('Synced')
      const chip = header(page).getByRole('button', { name: /Room KBHW/ })
      await expect(chip).toBeVisible()
      await chip.click()
      await expect(page.getByText('Connections')).toBeVisible()
      // Words show in the chip when something is wrong.
      await page.goto('play.html#game/ten')
      await expect(header(page).getByRole('button', { name: /^Room/ })).toContainText('Syncing…')
      await page.goto('play.html#game/mail')
      await expect(header(page).getByRole('button', { name: /^Room/ })).toContainText('Offline')
    })

    test('AC-UI-19: no wordmark in the game header', async ({ page }) => {
      await expect(header(page)).not.toContainText('Tiles')
    })

    test('AC-UI-20: a quieter rack with one sort toggle', async ({ page }) => {
      await expect(rack(page)).not.toContainText('Your rack')
      await expect(rack(page)).toContainText('Opening 27 / 30')
      const sorts = rack(page).getByRole('button', { name: /^Sort/ })
      await expect(sorts).toHaveCount(1)
      const before = await sorts.getAttribute('aria-label')
      await sorts.click()
      await expect(sorts).not.toHaveAttribute('aria-label', before ?? '')
    })

    test('AC-UI-21: Undo and Reset turn are icon buttons', async ({ page }) => {
      for (const name of ['Undo', 'Reset turn']) {
        const b = page.getByRole('button', { name, exact: true })
        await expect(b).toBeVisible()
        await expect(b).toHaveText('')
        await expect(b).toHaveAttribute('title', name)
      }
      await expect(page.getByRole('button', { name: 'Draw & pass' })).toHaveText('Draw & pass')
      await expect(page.getByRole('button', { name: 'Done', exact: true })).toHaveText('Done')
    })

    test('AC-UI-22: one reason at a time', async ({ page }) => {
      // The rack already shows the opening total, so no hint repeats it.
      await expect(page.getByText(/Opening needs/)).toHaveCount(0)
      await page.getByRole('button', { name: 'New set' }).click()
      await expect(page.getByText('Fix the sets marked red')).toBeVisible()
    })

    test('AC-UI-23: no placed-this-turn dots', async ({ page }) => {
      const placed = table(page).getByRole('button', { name: 'blue 8', exact: true })
      await expect(placed.locator('span.rounded-full')).toHaveCount(0)
    })

    test('AC-UI-24: player rows only say what is unusual', async ({ page }) => {
      const board = page.getByRole('table', { name: 'Scoreboard' })
      const row = (name: string) => board.getByRole('row').filter({ hasText: name })
      await expect(board.getByRole('img', { name: 'Waiting' })).toHaveCount(0)
      await expect(row('Jordan').getByRole('img')).toHaveCount(0)
      await expect(row('Sam').getByRole('img', { name: 'Not opened yet' })).toBeVisible()
      await expect(row('Maya').getByRole('img', { name: 'Up next' })).toBeVisible()
      await expect(row('You').getByRole('img', { name: 'Thinking' })).toBeVisible()
    })
  })
}
