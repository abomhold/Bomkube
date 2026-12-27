import { useState } from 'react'
import { formatRoomLink } from '../../net/room/room'
import { HomeScreen } from '../../ui/screens/lobby/HomeScreen'
import { browserRandom, masterSecret, newRoom, savedName, saveName } from './identity'

/** Home for real rooms (#online): your name and Create room. Recent rooms come with storage. */
export function OnlineHome() {
  const [name, setName] = useState(() => savedName(localStorage))
  return (
    <HomeScreen
      name={name}
      recent={[]}
      onName={(n) => {
        setName(n)
        saveName(localStorage, n)
      }}
      onCreate={() => {
        const room = newRoom(masterSecret(localStorage, browserRandom), browserRandom)
        location.hash = `#${formatRoomLink(room)}`
      }}
    />
  )
}
