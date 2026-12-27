import { useState } from 'react'
import { HomeScreen } from '../ui/screens/lobby/HomeScreen'
import { LobbyScreen, type LobbySetting } from '../ui/screens/lobby/LobbyScreen'

const RECENT = [
  { code: 'K7QM', hue: 150, players: 'Maya, Jordan, Sam', when: 'Your turn', yourTurn: true },
  { code: 'T4XB', hue: 30, players: 'Priya, Leo', when: '2 h ago' },
  { code: 'P9WD', hue: 265, players: 'Ana, Kofi, Mei, Tom +3', when: 'Finished' },
]

/** Home with fake data. Create room goes to the demo lobby. */
export function DemoHome() {
  const [name, setName] = useState('Alex')
  return (
    <HomeScreen
      name={name}
      onName={setName}
      recent={RECENT}
      onCreate={() => {
        location.hash = '#lobby'
      }}
      onOpen={() => {
        location.hash = '#game/mockup'
      }}
    />
  )
}

const SETTINGS: LobbySetting[] = [
  {
    label: 'Deck',
    value: 'auto',
    options: [
      { value: 'auto', label: 'Auto for 4 players' },
      { value: 'standard', label: '4 colours, 2 jokers' },
      { value: 'six', label: '6 colours, 4 jokers' },
    ],
  },
  {
    label: 'Opening points',
    value: '30',
    options: [
      { value: '0', label: 'Off' },
      { value: '30', label: '30' },
      { value: '50', label: '50' },
    ],
  },
  {
    label: 'Pace',
    value: 'live',
    options: [
      { value: 'live', label: 'Live · 2 min a turn' },
      { value: 'slow', label: 'Relaxed · 1 day a turn' },
      { value: 'mail', label: 'By mail · no timer' },
    ],
  },
]

const PLAYERS = ['Alex', 'Maya', 'Jordan', 'Sam']

/** The note the host sees instead of Start until the lobby can start games. */
export const EARLY_START_NOTE = 'Starting a game comes in the next update. For now, the lobby shows who is connected.'

/**
 * The lobby with fake data: as the room's creator, or (`guest`) as someone who joined; `early` is
 * the creator's lobby before games can start.
 */
export function DemoLobby({ guest, early = false }: { guest: boolean; early?: boolean }) {
  const [settings, setSettings] = useState(SETTINGS)
  const [started, setStarted] = useState(false)
  const you = guest ? 3 : 0
  return (
    <LobbyScreen
      room="K7QM"
      host={!guest}
      players={PLAYERS.map((name, seat) => ({ seat, name, you: seat === you, host: seat === 0 }))}
      settings={settings}
      waitingFor={started ? 'Waiting for Jordan and Sam to be ready…' : null}
      startNote={early ? EARLY_START_NOTE : undefined}
      onSetting={(label, value) => setSettings((all) => all.map((s) => (s.label === label ? { ...s, value } : s)))}
      onStart={() => setStarted(true)}
    />
  )
}
