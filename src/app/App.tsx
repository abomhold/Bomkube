import { useEffect, useState } from 'react'
import { KitPage } from '../kit/KitPage'
import { DemoGame } from './DemoGame'
import { DemoJoin } from './DemoJoin'
import { DemoHome, DemoLobby } from './DemoLobby'
import { LocalPlay } from './LocalPlay'
import { OnlineHome } from './online/OnlineHome'
import { OnlineRoom } from './online/OnlineRoom'
import { parseRoute } from './routes'

export function App() {
  const [route, setRoute] = useState(() => parseRoute(location.hash))
  useEffect(() => {
    const on = () => setRoute(parseRoute(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  if (route.page === 'play') return <LocalPlay inGame={route.game} />
  if (route.page === 'kit') return <KitPage />
  if (route.page === 'home') return <DemoHome />
  if (route.page === 'lobby')
    return <DemoLobby key={`${route.guest}${route.early}`} guest={route.guest} early={route.early} />
  if (route.page === 'online') return <OnlineHome />
  if (route.page === 'room') return <OnlineRoom room={route.room} step={route.step} />
  if (route.page === 'join') return <DemoJoin key={route.screen} screen={route.screen} />
  return <DemoGame key={route.scenario} scenario={route.scenario} />
}
