import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { MAX_PLAYERS } from '../engine'
import { type GameOutcome, type LocalGame, newGame, rematch, seedHex } from '../local/game'
import { engineRules } from '../local/rules'
import { decodeSave, encodeSave } from '../local/save'
import { checkSetup, defaultSetup, type LocalSetup, spareName } from '../local/setup'
import { createLocalSource, type LocalClock } from '../local/source'
import { GameScreen } from '../ui/screens/GameScreen'
import { HandoverScreen } from '../ui/screens/local/HandoverScreen'
import { SetupScreen } from '../ui/screens/local/SetupScreen'
import { createGameStore } from '../ui/store'

// The browser side of the local game (docs/demo.md): storage, randomness and timers live here.
const SAVE_KEY = 'tiles.local.game'
const SETUP_KEY = 'tiles.local.setup'

const realClock: LocalClock = { now: () => Date.now(), later: (fn, ms) => void setTimeout(fn, ms) }
const randomSeed = () => crypto.getRandomValues(new Uint8Array(16))

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // storage can be blocked; the game still works, it just isn't saved
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {}
}

const loadGame = () => decodeSave(read(SAVE_KEY))
const saveGame = (game: LocalGame) => write(SAVE_KEY, encodeSave(game))

function loadSetup(): LocalSetup {
  try {
    const checked = checkSetup(JSON.parse(read(SETUP_KEY) ?? 'null'))
    if (checked.ok) return checked.setup
  } catch {}
  return defaultSetup('You')
}

/** `#play` is setup, `#play/game` the game. The game lives in storage, so both survive a reload. */
export function LocalPlay({ inGame }: { inGame: boolean }) {
  const [game, setGame] = useState(loadGame)
  const [setup, setSetup] = useState(loadSetup)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (inGame && !game) location.replace('#play')
  }, [inGame, game])

  const begin = (started: GameOutcome) => {
    if (!started.ok) return setProblem(started.reason)
    saveGame(started.game)
    setGame(started.game)
    setProblem(null)
    location.hash = '#play/game'
  }
  const leave = () => {
    setGame(loadGame())
    location.hash = '#play'
  }

  if (inGame && game) {
    return (
      <LocalGameView
        key={seedHex(game.seed)}
        game={game}
        onLeave={leave}
        onRematch={() => begin(rematch(game, randomSeed()))}
      />
    )
  }

  const change = (next: LocalSetup) => {
    setSetup(next)
    setProblem(null)
  }
  return (
    <SetupScreen
      seats={setup.seats}
      openingPoints={setup.openingPoints}
      maxSeats={MAX_PLAYERS}
      canContinue={game !== null && !game.state.result}
      problem={problem}
      onSeat={(i, patch) => change({ ...setup, seats: setup.seats.map((s, n) => (n === i ? { ...s, ...patch } : s)) })}
      onAdd={() => change({ ...setup, seats: [...setup.seats, { name: spareName(setup.seats), bot: true }] })}
      onRemove={(i) => change({ ...setup, seats: setup.seats.filter((_, n) => n !== i) })}
      onOpening={(points) => change({ ...setup, openingPoints: points as LocalSetup['openingPoints'] })}
      onStart={() => {
        const checked = checkSetup(setup)
        if (!checked.ok) return setProblem(checked.reason)
        write(SETUP_KEY, JSON.stringify(checked.setup))
        begin(newGame(checked.setup, randomSeed()))
      }}
      onContinue={() => {
        location.hash = '#play/game'
      }}
    />
  )
}

function LocalGameView(p: { game: LocalGame; onLeave: () => void; onRematch: () => void }) {
  const source = useMemo(() => createLocalSource(p.game, { clock: realClock, onMove: saveGame }), [p.game])
  useEffect(() => {
    source.start()
    return () => source.stop()
  }, [source])
  const handover = useSyncExternalStore(source.subscribe, source.handover)
  const viewer = useSyncExternalStore(source.subscribe, () => source.getSnapshot().you)
  // A new store for each person at the device: an arrangement never carries over to someone else's rack.
  // biome-ignore lint/correctness/useExhaustiveDependencies: viewer is the reason to rebuild
  const store = useMemo(() => createGameStore(source, engineRules(p.game.state.config)), [source, viewer])

  if (handover !== null) {
    return <HandoverScreen name={p.game.setup.seats[handover]!.name} onShow={source.reveal} />
  }
  return <GameScreen store={store} local onLeave={p.onLeave} onRematch={p.onRematch} />
}
