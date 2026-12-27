import { SCENARIOS } from '../ui/mock/scenarios'
import { PhoneFrame, Section } from './parts'

const JOIN = [
  ['ask', '1. Ask to join'],
  ['waiting', 'Waiting to be let in'],
  ['expired', 'Request ran out'],
  ['let-in', '2. Let Sam in?'],
  ['connected', '3. Connected, go back'],
  ['joining', '4. Joining 3 of 5'],
  ['failed', "Couldn't connect"],
  ['rejoin', 'Rejoin'],
  ['let-back-in', 'Let Sam back in?'],
  ['elsewhere', 'Open in another tab'],
  ['pass-back', 'Paste into your waiting tab'],
] as const

export function ScreenSections() {
  return (
    <>
      <Section
        id="joining"
        title="Joining"
        note="Players pass two links by hand. Whoever opens a link gets one big button for what to send back."
      >
        <div className="flex gap-5 overflow-x-auto pb-4">
          {JOIN.map(([id, label]) => (
            <PhoneFrame key={id} hash={`#join/${id}`} label={label} />
          ))}
        </div>
      </Section>
      <Section
        id="rooms"
        title="Before and after the game"
        note="Home, the lobby (as the room's creator and as someone who joined) and the result. Fake data; Start and the settings work."
      >
        <div className="flex gap-5 overflow-x-auto pb-4">
          <PhoneFrame hash="#play" label="Local game setup (real)" />
          <PhoneFrame hash="#home" label="Home" />
          <PhoneFrame hash="#lobby" label="Lobby (creator)" />
          <PhoneFrame hash="#lobby/guest" label="Lobby (joined)" />
          <PhoneFrame hash="#game/over" label="Result" />
          <PhoneFrame hash="#game/over-online" label="Result (online, Play again)" />
        </div>
      </Section>
      <Section
        id="games"
        title="Whole screens"
        note="Playable demos with fake players who draw when it's their turn. Open one full size to try drag-and-drop or tap a tile, then tap where it goes."
      >
        <div className="flex gap-5 overflow-x-auto pb-4">
          {SCENARIOS.filter((s) => !s.id.startsWith('over')).map((s) => (
            <PhoneFrame key={s.id} hash={`#game/${s.id}`} label={s.title} landscape />
          ))}
        </div>
      </Section>
    </>
  )
}
