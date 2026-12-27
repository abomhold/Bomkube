// A real room (#r/…): the room tab, or a new tab that hands its link to the room tab
// (docs/net.md, "The browser shell"). Screens are the joining screens and the lobby.

import { bytesToHex } from '@noble/hashes/utils.js'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { engineRules as uiRules } from '../../local/rules'
import { formatRoomLink, type RoomRef, roomCode, type Step } from '../../net/room/room'
import { GameScreen } from '../../ui/screens/GameScreen'
import { JoinLayout, Title } from '../../ui/screens/join/JoinLayout'
import {
  AskToJoin,
  ConnectedGoBack,
  LetIn,
  PassLinkBack,
  RoomOpenElsewhere,
  WaitingToJoin,
} from '../../ui/screens/join/JoinScreens'
import { LobbyScreen } from '../../ui/screens/lobby/LobbyScreen'
import { createGameStore } from '../../ui/store'
import { REQUEST_MS } from './dialer'
import { broadcastBus, handOff, putPending, roomChannel, takePending } from './handoff'
import { savedName, saveName } from './identity'
import { copyLink, pastedText, shareLink } from './share'
import { linkTo, RoomShell } from './shell'

type View =
  | { kind: 'loading' }
  | { kind: 'room'; shell: RoomShell }
  | { kind: 'elsewhere'; letIn: boolean }
  | { kind: 'let-in'; name: string; link: string }
  | { kind: 'connected' }
  | { kind: 'pass-back'; link: string }

const timer = { after: (ms: number, fn: () => void) => void setTimeout(fn, ms) }

/** What this tab does with the link it was opened on. Run once per link, even under StrictMode. */
async function decide(room: RoomRef, step: Step | undefined): Promise<View> {
  const secret = bytesToHex(room.secret)
  const code = roomCode(room.secret)
  if (step?.kind === 'welcome') {
    const bus = broadcastBus(roomChannel(code))
    const reply = await handOff(bus, localStorage, timer, { t: 'welcome', secret, code: step.code })
    bus.close()
    return reply ? { kind: 'connected' } : { kind: 'pass-back', link: linkTo(formatRoomLink(room, step)) }
  }
  if (step?.kind === 'request') {
    const name = step.name ?? 'Someone'
    const bus = broadcastBus(roomChannel(code))
    const reply = await handOff(bus, localStorage, timer, {
      t: 'request',
      secret,
      code: step.code,
      name: step.name ?? '',
    })
    bus.close()
    if (reply?.t === 'answer')
      return { kind: 'let-in', name, link: linkTo(formatRoomLink(room, { kind: 'welcome', code: reply.code })) }
    // No room tab answered: become it, if the lock is free. Take the request out of storage
    // first, or the new shell would find it there and answer it a second time; put it back for
    // a room tab that is asleep if the lock isn't free.
    const pending = takePending(localStorage, secret)
    const shell = await RoomShell.open(room)
    if (!shell) {
      if (pending !== null) putPending(localStorage, secret, pending)
      return { kind: 'elsewhere', letIn: true }
    }
    history.replaceState(null, '', `#${formatRoomLink(room)}`)
    const welcome = await shell.answerRequest(step.code, name, false)
    if (welcome !== null) shell.showLetIn(name, welcome)
    return { kind: 'room', shell }
  }
  const shell = await RoomShell.open(room)
  return shell ? { kind: 'room', shell } : { kind: 'elsewhere', letIn: false }
}

const decided = new Map<string, Promise<View>>()

export function OnlineRoom({ room, step }: { room: RoomRef; step?: Step | undefined }) {
  const [view, setView] = useState<View>({ kind: 'loading' })
  const key = formatRoomLink(room, step)
  useEffect(() => {
    let live = true
    let p = decided.get(key)
    if (!p) {
      p = decide(room, step)
      decided.set(key, p)
    }
    void p.then((v) => live && setView(v))
    return () => {
      live = false
    }
  }, [key, room, step])

  const code = roomCode(room.secret)
  switch (view.kind) {
    case 'loading':
      return (
        <JoinLayout room={code}>
          <Title>Opening the room…</Title>
        </JoinLayout>
      )
    case 'elsewhere':
      return <RoomOpenElsewhere room={code} letIn={view.letIn} />
    case 'connected':
      return <ConnectedGoBack room={code} />
    case 'pass-back':
      return <PassLinkBack room={code} onCopy={() => void copyLink(view.link)} />
    case 'let-in':
      return (
        <LetIn
          mode="join"
          room={code}
          name={view.name}
          onShare={() => void shareLink(view.link)}
          onCopy={() => void copyLink(view.link)}
          onIgnore={() => window.close()}
        />
      )
    case 'room':
      return <Room shell={view.shell} />
  }
}

function Room({ shell }: { shell: RoomShell }) {
  const s = useSyncExternalStore(shell.subscribe, shell.getState)
  const [name, setName] = useState(() => savedName(localStorage))
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (s.phase !== 'waiting') return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [s.phase])

  const notice = s.notice && (
    <div
      role="alert"
      className="fixed inset-x-4 top-4 z-50 flex items-center gap-3 rounded-xl border border-gold/40 bg-sidebar px-4 py-3 text-sm font-semibold text-gold"
    >
      <span className="flex-1">{s.notice}</span>
      <button type="button" onClick={() => shell.dismissNotice()} className="text-muted">
        Dismiss
      </button>
    </div>
  )

  let screen: React.ReactNode
  if (s.letIn) {
    const link = s.letIn.link
    screen = (
      <LetIn
        mode="join"
        room={s.code}
        name={s.letIn.name}
        onShare={() => void shareLink(link)}
        onCopy={() => void copyLink(link)}
        onIgnore={() => shell.dismissLetIn()}
      />
    )
  } else if (s.phase === 'game') {
    screen = <OnlineGame key={s.gameId ?? 'none'} shell={shell} />
  } else if (s.phase === 'lobby') {
    const players = s.members.map((m, seat) => ({
      seat,
      name: m.name,
      you: m.key === s.me,
      host: m.key === shell.room.creator,
      connected: m.connected,
    }))
    screen = (
      <LobbyScreen
        room={s.code}
        host={s.creator}
        players={players}
        settings={s.creator ? [openingSetting(s.openingPoints)] : []}
        onSetting={(_label, value) => shell.setOpeningPoints(Number(value))}
        onStart={() => shell.start()}
        onShare={() => void shareLink(shell.roomLink())}
        onCopy={() => void copyLink(shell.roomLink())}
      />
    )
  } else if (s.phase === 'ask') {
    const send = (how: (url: string) => Promise<boolean>) => {
      void shell.requestReady().then(async () => {
        const link = shell.requestLink(name)
        if (link !== null && (await how(link))) shell.requestSent(name)
      })
    }
    screen = (
      <AskToJoin
        mode="join"
        room={s.code}
        name={name}
        onName={(n) => {
          setName(n)
          saveName(localStorage, n)
        }}
        onShare={() => send(shareLink)}
        onCopy={() => send(copyLink)}
      />
    )
  } else {
    const left = s.request ? Math.max(0, Math.ceil((s.request.expiresAt - now) / 1000)) : 0
    screen = (
      <WaitingToJoin
        mode="join"
        room={s.code}
        left={left}
        total={REQUEST_MS / 1000}
        onNewRequest={() => void shell.makeRequest().then(() => shell.requestSent(name))}
        onPaste={() =>
          void pastedText().then((t) => {
            if (t) void shell.paste(t)
          })
        }
      />
    )
  }
  return (
    <>
      {notice}
      {screen}
    </>
  )
}

const openingSetting = (points: number) => ({
  label: 'Opening points',
  value: String(points),
  options: [
    { value: '0', label: 'Off' },
    { value: '30', label: '30' },
    { value: '50', label: '50' },
  ],
})

/** The game screen on the room's game. */
function OnlineGame({ shell }: { shell: RoomShell }) {
  const source = useMemo(() => shell.gameSource(), [shell])
  const store = useMemo(() => (source ? createGameStore(source, uiRules(shell.gameConfig())) : null), [source, shell])
  if (!store) return null
  return <GameScreen store={store} onLobby={() => shell.backToLobby()} />
}
