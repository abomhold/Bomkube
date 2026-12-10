// The engine's public API. Pure and synchronous: no DOM, no clock, no randomness of its own.
// Import from 'src/engine' rather than from the modules directly.

export { activeCount, apply, poolSize, seatOnTurn } from './apply'
export { botMove, findRackSets } from './bot'
export { checkConfig, defaultConfig, MAX_PLAYERS, MIN_PLAYERS, normalCount, tileCount } from './config'
export { ENGINE_VERSION, serialise, stateHash } from './hash'
export { checkStrictJoker, jokerFaces } from './jokers'
export { type PlayInput, type PlayOutput, validatePlay } from './play'
export { below, createStream, type Stream, shuffle } from './random'
export { type CanonicalSet, canonicalSet, isValidSet, type Reading, readGroup, readRun } from './sets'
export { init } from './setup'
export { canonicalTable } from './table'
export {
  colour,
  isJoker,
  isTile,
  JOKER_PENALTY,
  jokerId,
  penalty,
  rackPenalty,
  tileId,
  tileLabel,
  value,
} from './tiles'
export type * from './types'
export { fail, ok } from './types'
export { type PlayerView, type PublicView, playerView, publicView } from './views'
