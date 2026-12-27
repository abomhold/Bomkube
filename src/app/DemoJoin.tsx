import { useEffect, useState } from 'react'
import {
  AskToJoin,
  ConnectedGoBack,
  JoinFailed,
  Joining,
  LetIn,
  PassLinkBack,
  RoomOpenElsewhere,
  WaitingToJoin,
} from '../ui/screens/join/JoinScreens'

const ROOM = 'K7QM'

/** One joining screen with fake data, for the kit and for trying on a phone. */
export function DemoJoin({ screen }: { screen: string }) {
  const [name, setName] = useState('Sam')
  const [left, setLeft] = useState(screen === 'expired' ? 0 : 252)
  useEffect(() => {
    if (screen !== 'waiting') return
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [screen])

  switch (screen) {
    case 'waiting':
    case 'expired':
      return <WaitingToJoin mode="join" room={ROOM} left={left} total={300} onNewRequest={() => setLeft(300)} />
    case 'let-in':
      return <LetIn mode="join" room={ROOM} name="Sam" />
    case 'let-back-in':
      return <LetIn mode="rejoin" room={ROOM} name="Sam" />
    case 'connected':
      return <ConnectedGoBack room={ROOM} />
    case 'joining':
      return (
        <Joining
          room={ROOM}
          steps={[
            { label: 'Connected to Maya', state: 'done' },
            { label: 'Connecting you to the others', state: 'active', detail: '3 of 5' },
            { label: 'Loading the game', state: 'todo' },
            { label: 'Verifying moves', state: 'todo' },
          ]}
        />
      )
    case 'failed':
      return <JoinFailed room={ROOM} name="Maya" />
    case 'elsewhere':
      return <RoomOpenElsewhere room={ROOM} />
    case 'pass-back':
      return <PassLinkBack room={ROOM} />
    case 'rejoin':
      return <AskToJoin mode="rejoin" room={ROOM} name={name} onName={setName} />
    default:
      return <AskToJoin mode="join" room={ROOM} name={name} onName={setName} />
  }
}
