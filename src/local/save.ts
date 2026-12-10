// Saving a local game as text and loading it back. Pure: the caller owns the storage.
// A save is the setup, the seed and the moves; loading replays them through the engine, so a
// save that doesn't replay cleanly is ignored rather than half-loaded. See docs/demo.md ("Saving").

import type { Move } from '../engine'
import { type LocalGame, newGame, playMove, seedHex } from './game'
import { checkSetup } from './setup'

const VERSION = 1
const MAX_MOVES = 100_000

export function encodeSave(game: LocalGame): string {
  return JSON.stringify({ v: VERSION, setup: game.setup, seed: seedHex(game.seed), moves: game.moves })
}

function parseSeed(hex: unknown): Uint8Array | null {
  if (typeof hex !== 'string' || !/^([0-9a-f]{2}){1,256}$/.test(hex)) return null
  return Uint8Array.from(hex.match(/../g)!, (pair) => Number.parseInt(pair, 16))
}

export function decodeSave(text: string | null | undefined): LocalGame | null {
  if (!text) return null
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof raw !== 'object' || raw === null) return null
  const { v, setup, seed, moves } = raw as Record<string, unknown>
  if (v !== VERSION || !Array.isArray(moves) || moves.length > MAX_MOVES) return null
  const checked = checkSetup(setup)
  const bytes = parseSeed(seed)
  if (!checked.ok || !bytes) return null
  const started = newGame(checked.setup, bytes)
  if (!started.ok) return null
  let game = started.game
  for (const move of moves as unknown[]) {
    // Only the moves a local game makes; the engine checks everything else about them.
    const type = (move as { type?: unknown } | null)?.type
    if (type !== 'play' && type !== 'draw') return null
    const next = playMove(game, move as Move)
    if (!next.ok) return null
    game = next.game
  }
  return game
}
