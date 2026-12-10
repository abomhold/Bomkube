// Setting up a local game: who sits where and which rules. Pure. See docs/demo.md ("Setup").

import { type Config, defaultConfig, MAX_PLAYERS, MIN_PLAYERS } from '../engine'

export interface SeatSetup {
  name: string
  /** A bot moves by itself; otherwise a person on this device plays the seat. */
  bot: boolean
}

export const OPENING_CHOICES = [0, 30, 50] as const
export type OpeningPoints = (typeof OPENING_CHOICES)[number]

export interface LocalSetup {
  seats: SeatSetup[]
  openingPoints: OpeningPoints
}

export const MAX_NAME = 20
export const BOT_NAMES = ['Maya', 'Jordan', 'Sam', 'Priya', 'Leo', 'Ana', 'Kofi', 'Mei', 'Tom'] as const

export type SetupCheck = { ok: true; setup: LocalSetup } | { ok: false; reason: string }

const refuse = (reason: string): SetupCheck => ({ ok: false, reason })

/** Checks a setup from the form or from storage, and returns a clean copy with trimmed names. */
export function checkSetup(raw: unknown): SetupCheck {
  if (typeof raw !== 'object' || raw === null) return refuse('Setup is missing')
  const { seats, openingPoints } = raw as { seats?: unknown; openingPoints?: unknown }
  if (!Array.isArray(seats) || seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    return refuse(`A game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players`)
  }
  const clean: SeatSetup[] = []
  for (const seat of seats as unknown[]) {
    if (typeof seat !== 'object' || seat === null) return refuse('A player is missing')
    const { name, bot } = seat as { name?: unknown; bot?: unknown }
    if (typeof name !== 'string' || typeof bot !== 'boolean') return refuse('A player is missing')
    const trimmed = name.trim()
    if (trimmed === '') return refuse('Every player needs a name')
    if (trimmed.length > MAX_NAME) return refuse(`Names can be up to ${MAX_NAME} characters`)
    clean.push({ name: trimmed, bot })
  }
  if (clean[0]!.bot) return refuse('The first player must be a person')
  const opening = OPENING_CHOICES.find((n) => n === openingPoints)
  if (opening === undefined) return refuse('Opening points must be Off, 30 or 50')
  return { ok: true, setup: { seats: clean, openingPoints: opening } }
}

/** The engine config for a setup: the default tile set for its seat count, with the chosen opening rule. */
export function setupConfig(setup: LocalSetup): Config {
  return { ...defaultConfig(setup.seats.length), openingPoints: setup.openingPoints }
}

/** You against `bots` bots. */
export function defaultSetup(name: string, bots = 3): LocalSetup {
  return {
    seats: [{ name, bot: false }, ...BOT_NAMES.slice(0, bots).map((n) => ({ name: n, bot: true }))],
    openingPoints: 30,
  }
}

/** A name for a new seat that no seat has yet. */
export function spareName(seats: readonly SeatSetup[]): string {
  const taken = new Set(seats.map((s) => s.name.trim()))
  return BOT_NAMES.find((n) => !taken.has(n)) ?? `Player ${seats.length + 1}`
}
