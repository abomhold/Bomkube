// docs/ui.md, "Scoreboard and history table": at phone landscape (the test bed) and wide.
import { expect, type Page, test } from '@playwright/test'

const SIZES = [
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'wide', width: 1440, height: 900 },
]

const scoreboard = (page: Page) => page.getByRole('table', { name: 'Scoreboard' })
const history = (page: Page) => page.getByRole('table', { name: 'History' })

async function showHistory(page: Page) {
  // Wide screens keep history in a tab beside chat; phones open it from the header.
  await page
    .getByRole('tab', { name: 'history' })
    .or(page.locator('main header').getByRole('button', { name: 'History' }))
    .click()
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto('play.html#game/mockup')
    })

    test('AC-UI-37: players are a score table with icon headers', async ({ page }) => {
      await expect(scoreboard(page)).toBeVisible()
      await expect(scoreboard(page).getByRole('columnheader', { name: 'Tiles left' })).toBeVisible()
      // Phones have no points column (AC-UI-9).
      await expect(scoreboard(page).getByRole('columnheader', { name: 'Points' })).toHaveCount(
        size.name === 'wide' ? 1 : 0,
      )
      await expect(scoreboard(page).getByRole('row')).toHaveCount(5) // header + 4 players
    })

    test('AC-UI-38: status is an icon labelled with the words', async ({ page }) => {
      const row = (name: string) => scoreboard(page).getByRole('row').filter({ hasText: name })
      await expect(row('You').getByRole('img', { name: 'Thinking' })).toBeVisible()
      await expect(row('Maya').getByRole('img', { name: 'Up next' })).toBeVisible()
      await expect(row('Sam').getByRole('img', { name: 'Not opened yet' })).toBeVisible()
      await expect(row('Jordan').getByRole('img')).toHaveCount(0)
      await expect(scoreboard(page)).not.toContainText('Not opened yet')
    })

    test('AC-UI-39: points add up from history', async ({ page }) => {
      // Mockup history: Maya opened for 30 then played a 4-tile move; see scenarios.ts.
      const maya = scoreboard(page).getByRole('row').filter({ hasText: 'Maya' })
      if (size.name === 'wide') await expect(maya.getByRole('cell').last()).toHaveText('42')
      await maya.click()
      await expect(page.getByText(/42 points played/)).toBeVisible()
    })

    test('AC-UI-40: current player first and highlighted', async ({ page }) => {
      const first = scoreboard(page).getByRole('row').nth(1)
      await expect(first).toContainText('You')
      await expect(first).toHaveAttribute('aria-current', 'true')
    })

    test('AC-UI-41, AC-UI-42: history is a table of icons and numbers, newest first', async ({ page }) => {
      await showHistory(page)
      const rows = history(page).getByRole('row')
      await expect(rows.nth(0)).toContainText('7')
      await expect(rows.nth(0).getByRole('img', { name: 'Sam drew' })).toBeVisible()
      await expect(rows.nth(0)).toContainText('+1')
      const mayaPlay = rows.filter({ has: page.getByRole('img', { name: 'Maya played 4 tiles' }) })
      await expect(mayaPlay).toContainText('−4')
      await expect(mayaPlay).toContainText('+12')
      await expect(history(page)).not.toContainText('drew')
      // The newest move isn't settled yet; the ones before it are.
      await expect(rows.nth(0).getByRole('img', { name: 'Settled' })).toHaveCount(0)
      await expect(rows.nth(1).getByRole('img', { name: 'Settled' })).toBeVisible()
      await page.goto('play.html#game/mail')
      await showHistory(page)
      await expect(history(page).getByRole('img', { name: /made two different moves for turn/ })).toHaveCount(1)
    })

    test('AC-UI-43: tapping a row shows the table then', async ({ page }) => {
      await showHistory(page)
      await history(page).getByRole('row').nth(2).click()
      await expect(page.getByText('Table after turn 5')).toBeVisible()
    })

    test('AC-UI-44: no row wraps', async ({ page }) => {
      await showHistory(page)
      for (const t of [scoreboard(page), history(page)]) {
        const heights = await t
          .getByRole('row')
          .evaluateAll((rows) => rows.map((r) => (r as HTMLElement).getBoundingClientRect().height))
        for (const h of heights) expect(h).toBeLessThan(48)
      }
    })
  })
}
