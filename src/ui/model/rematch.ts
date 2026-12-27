// The line under Play again on the result screen (ui.md, "Playing again").

import type { Rematch } from '../contract'

/** "Maya, Sam and Ana". */
export function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/** "Maya and Sam are in · waiting for Ana · Leo isn't connected". */
export function rematchLine(r: Rematch): string {
  const away = new Set(r.notConnected)
  const waiting = r.waitingFor.filter((n) => !away.has(n))
  const parts: string[] = []
  if (r.inNames.length > 0) parts.push(`${listNames(r.inNames)} ${r.inNames.length === 1 ? 'is' : 'are'} in`)
  if (waiting.length > 0) parts.push(`${parts.length === 0 ? 'Waiting' : 'waiting'} for ${listNames(waiting)}`)
  if (r.notConnected.length > 0)
    parts.push(`${listNames(r.notConnected)} ${r.notConnected.length === 1 ? "isn't" : "aren't"} connected`)
  return parts.join(' · ')
}
