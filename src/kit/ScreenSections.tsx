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
        id="games"
        title="Whole screens"
        note="Playable demos with fake players who draw when it's their turn. Open one full size to try drag-and-drop or tap a tile, then tap where it goes."
      >
        <div className="flex gap-5 overflow-x-auto pb-4">
          {SCENARIOS.map((s) => (
            <PhoneFrame key={s.id} hash={`#game/${s.id}`} label={s.title} landscape />
          ))}
        </div>
      </Section>
    </>
  )
}
