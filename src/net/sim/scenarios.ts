// fast-check generators for simulator scenarios, one per regime the
// properties in net.md talk about.

import * as fc from 'fast-check'
import { easyConfig } from '../log/testkit'
import { Rng } from './clock'
import type { PeerConfig, Scenario } from './sim'

export const T = 10_000
export const G = 3_000
const DURATION = 240_000

function peerCfg(thinkMax: number): PeerConfig {
  return { T, G, thinkMin: 100, thinkMax, syncEvery: 4_000 }
}

/** Deterministic split of `n` seats into sides from a seed. */
function split(n: number, sizes: number[], seed: number): number[] {
  const seats = Array.from({ length: n }, (_, i) => i)
  const rng = new Rng(seed)
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[seats[i], seats[j]] = [seats[j]!, seats[i]!]
  }
  const groups = new Array<number>(n).fill(0)
  let k = 0
  sizes.forEach((size, g) => {
    for (let i = 0; i < size; i++) groups[seats[k++]!] = g
  })
  return groups
}

/**
 * Timely: reliable links, delays well under the turn time, and every player
 * moves within T - maxDelay of seeing their turn.
 */
const timelyBase = fc.record({
  seed: fc.integer({ min: 1, max: 2 ** 31 - 1 }),
  players: fc.integer({ min: 2, max: 10 }),
  maxDelay: fc.integer({ min: 10, max: 2_000 }),
})

function timely(b: { seed: number; players: number; maxDelay: number }): Scenario {
  return {
    seed: b.seed,
    players: b.players,
    link: { minDelay: 0, maxDelay: b.maxDelay, loss: 0, duplicate: 0 },
    peer: peerCfg(T - b.maxDelay - 100),
    duration: DURATION,
    partitions: [],
    outages: [],
    takeBack: [],
  }
}

export const timelyScenario = timelyBase.map(timely)

/**
 * Reliable links slower than the turn timer allows for: delays up to 2T, so a
 * move made in time can arrive after the voters' clocks run out.
 */
export const slowLinkScenario = fc
  .record({
    seed: fc.integer({ min: 1, max: 2 ** 31 - 1 }),
    players: fc.integer({ min: 3, max: 10 }),
    maxDelay: fc.integer({ min: T / 2, max: 2 * T }),
  })
  .map((b): Scenario => ({ ...timely(b), peer: peerCfg(T - 1_000) }))

/** Timely, plus one or more seats that take back moves after the next player built on them. */
export const takeBackScenario = fc
  .tuple(timelyBase, fc.integer({ min: 1, max: 2 ** 31 - 1 }), fc.integer({ min: 1, max: 3 }))
  .map(([b, s, k]) => {
    const rng = new Rng(s)
    const seats = new Set(Array.from({ length: k }, () => rng.int(0, b.players - 1)))
    // An easy deck, so about half the take-backs switch to a different move (the rest sign the draw again).
    return { ...timely(b), takeBack: [...seats], config: easyConfig(b.players) }
  })

/** Timely links within each side, and one split where one side holds a strict majority. */
export const majoritySplitScenario = fc
  .tuple(
    timelyBase.filter((b) => b.players >= 3),
    fc.integer({ min: 0, max: 2 ** 31 - 1 }),
    fc.integer({ min: 5_000, max: 60_000 }),
    fc.integer({ min: 20_000, max: 120_000 }),
  )
  .chain(([b, layout, from, len]) =>
    fc.integer({ min: Math.floor(b.players / 2) + 1, max: b.players - 1 }).map((maj) => ({
      ...timely(b),
      partitions: [{ from, to: from + len, groups: split(b.players, [maj, b.players - maj], layout) }],
    })),
  )

/**
 * The same splits, early and long, with small hands and hardly any pool, so about four games in ten
 * end while the network is split: someone goes out, or everyone passes.
 */
export const shortGameSplitScenario = majoritySplitScenario.map(
  (s): Scenario => ({
    ...s,
    partitions: s.partitions.map((p) => ({ ...p, from: 3_000, to: 123_000 })),
    config: { ...easyConfig(s.players), handSize: 5, copies: Math.ceil((s.players * 6) / 12) },
  }),
)

/** A split where no side has a majority: an even split, or three sides. */
export const noMajoritySplitScenario = fc
  .tuple(
    timelyBase.filter((b) => b.players >= 4),
    fc.integer({ min: 0, max: 2 ** 31 - 1 }),
    fc.integer({ min: 5_000, max: 60_000 }),
    fc.integer({ min: 20_000, max: 120_000 }),
  )
  .map(([b, layout, from, len]) => {
    const n = b.players
    const sizes = n % 2 === 0 ? [n / 2, n / 2] : [Math.floor(n / 2), Math.ceil(n / 2) - 1, 1]
    return { ...timely(b), partitions: [{ from, to: from + len, groups: split(n, sizes, layout) }] }
  })

/**
 * Anything goes: loss, duplicates, delays longer than the turn time, splits,
 * outages with lost memory, take-backs. Only convergence is promised here.
 */
export const chaosScenario = fc
  .record({
    seed: fc.integer({ min: 1, max: 2 ** 31 - 1 }),
    players: fc.integer({ min: 2, max: 10 }),
    maxDelay: fc.integer({ min: 10, max: 3 * T }),
    loss: fc.double({ min: 0, max: 0.4, noNaN: true }),
    duplicate: fc.double({ min: 0, max: 0.2, noNaN: true }),
    thinkMax: fc.integer({ min: 200, max: 2 * T }),
    splits: fc.array(fc.tuple(fc.integer({ min: 0, max: 2 ** 31 - 1 }), fc.integer({ min: 1, max: 3 })), {
      maxLength: 3,
    }),
    outages: fc.array(
      fc.record({
        peer: fc.nat(),
        from: fc.integer({ min: 0, max: DURATION }),
        len: fc.integer({ min: 1_000, max: 90_000 }),
        wipe: fc.constantFrom(undefined, 'keepOutbox' as const, 'loseOutbox' as const),
      }),
      { maxLength: 4 },
    ),
    takeBack: fc.array(fc.nat(), { maxLength: 2 }),
  })
  .map((c): Scenario => {
    const n = c.players
    const slot = DURATION / Math.max(1, c.splits.length)
    return {
      seed: c.seed,
      players: n,
      link: { minDelay: 0, maxDelay: c.maxDelay, loss: c.loss, duplicate: c.duplicate },
      peer: peerCfg(c.thinkMax),
      duration: DURATION,
      partitions: c.splits.map(([layout, sides], i) => {
        const rng = new Rng(layout)
        const groups = Array.from({ length: n }, () => rng.int(0, sides))
        const from = Math.floor(i * slot + rng.int(0, slot / 2))
        return { from, to: Math.floor(from + rng.int(1_000, slot / 2)), groups }
      }),
      outages: c.outages.map((o) => ({ peer: o.peer % n, from: o.from, to: o.from + o.len, wipe: o.wipe })),
      takeBack: c.takeBack.map((s) => s % n),
    }
  })
