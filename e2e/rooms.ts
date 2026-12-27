// Helpers for the browser tests of real rooms (online.spec.ts, again.spec.ts). Each player is one
// browser context: its own storage, so its own key. Links pass through the Copy buttons.

import { type Browser, type BrowserContext, expect, type Page } from '@playwright/test'

export const ORIGIN = 'http://localhost:4174'

/** A tiny deck, so a game ends in a few draws (net.md, "Playing again" › "How it is built"). */
export const TINY_DECK = { colours: 1, maxValue: 3, copies: 2, jokers: 0, handSize: 1, openingPoints: 0 }

export async function browserFor(browser: Browser, opts: { tinyDeck?: boolean } = {}): Promise<BrowserContext> {
  const ctx = await browser.newContext()
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN })
  await ctx.addInitScript(() => localStorage.setItem('bomkube:stun', '[]'))
  if (opts.tinyDeck) {
    await ctx.addInitScript((deck) => localStorage.setItem('bomkube:test-config', JSON.stringify(deck)), TINY_DECK)
  }
  return ctx
}

export const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())

/** Clicks a Copy button and returns what it put on the clipboard (a copy can wait for its link). */
export async function copy(page: Page, name: RegExp | string = /^Copy/): Promise<string> {
  await page.evaluate(() => navigator.clipboard.writeText(''))
  await page.getByRole('button', { name }).first().click()
  await expect.poll(() => clipboard(page), { timeout: 10_000 }).not.toBe('')
  return clipboard(page)
}

export async function createRoom(ctx: BrowserContext, name: string): Promise<{ page: Page; link: string }> {
  const page = await ctx.newPage()
  await page.goto('play.html#online')
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Create room' }).click()
  await expect(page.getByText('Invite your friends')).toBeVisible()
  return { page, link: await copy(page) }
}

/** The joiner opens the room link and copies their join request. */
export async function ask(ctx: BrowserContext, link: string, name: string): Promise<{ page: Page; request: string }> {
  const page = await ctx.newPage()
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Ask to join' })).toBeVisible()
  await page.getByLabel('Your name').fill(name)
  const request = await copy(page)
  await expect(page.getByText('Waiting for someone to let you in')).toBeVisible()
  return { page, request }
}

/** A member opens the request in a new tab and copies the welcome link it shows. */
export async function letIn(ctx: BrowserContext, request: string, name: string): Promise<string> {
  const page = await ctx.newPage()
  await page.goto(request)
  await expect(page.getByRole('heading', { name: `Let ${name} in?` })).toBeVisible()
  return copy(page)
}

export async function welcome(ctx: BrowserContext, link: string): Promise<void> {
  const page = await ctx.newPage()
  await page.goto(link)
  await expect(page.getByText('Connected. Go back to your game tab')).toBeVisible()
  await page.close()
}

export const players = (page: Page, n: number) =>
  expect(page.getByRole('heading', { name: `Players · ${n}` })).toBeVisible()

export const turnPill = (page: Page) => page.getByTestId('turn-pill')

/** Draws on whichever page is on turn; returns that page. */
export async function drawOnTurn(pages: Page[]): Promise<Page> {
  await expect
    .poll(async () => {
      for (const p of pages) if ((await turnPill(p).textContent())?.includes('Your turn')) return true
      return false
    })
    .toBe(true)
  for (const p of pages) {
    if (!(await turnPill(p).textContent())?.includes('Your turn')) continue
    await p.getByRole('button', { name: 'Draw & pass' }).click()
    await p.getByRole('button', { name: 'Confirm draw and pass' }).click()
    await expect(turnPill(p)).not.toContainText('Your turn')
    return p
  }
  throw new Error('nobody on turn')
}
