// Lobby: share the room link, see who has joined, pick the rules, start (docs/ui.md, AC-UI-34).
// Presentational. Only the creator's device can change settings or start; everyone else sees them read-only.

import { Copy, Crown, Share2 } from 'lucide-react'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { JoinLayout, Title } from '../join/JoinLayout'

export interface LobbyOption {
  value: string
  label: string
}

export interface LobbySetting {
  /** "Deck", "Opening points", "Pace": also the field's accessible name. */
  label: string
  value: string
  options: LobbyOption[]
}

export interface LobbyPlayer {
  seat: number
  name: string
  you: boolean
  host: boolean
  /** False for someone who joined but isn't connected to this device now. */
  connected?: boolean | undefined
}

export function LobbyScreen(p: {
  room: string
  players: LobbyPlayer[]
  settings: LobbySetting[]
  /** This device created the room. */
  host: boolean
  /** Set once Start was pressed: "Waiting for Jordan and Sam". Settings lock. */
  waitingFor?: string | null
  onShare?: () => void
  onCopy?: () => void
  onSetting?: (label: string, value: string) => void
  onStart?: () => void
}) {
  const started = p.waitingFor != null
  const hostName = p.players.find((x) => x.host)?.name ?? 'the host'
  return (
    <JoinLayout room={p.room}>
      <Title sub="Anyone with the link can ask to join. It works for 2 to 10 players.">Invite your friends</Title>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Button variant={p.host ? 'secondary' : 'primary'} onClick={p.onShare}>
          <Share2 className="size-4" aria-hidden="true" /> Share link
        </Button>
        <Button variant="outline" onClick={p.onCopy}>
          <Copy className="size-4" aria-hidden="true" /> Copy
        </Button>
      </div>
      <section className="text-left">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Players · {p.players.length}
        </h2>
        <ul aria-label="Players" className="grid grid-cols-2 gap-2">
          {p.players.map((x) => (
            <li key={x.seat} className="flex items-center gap-2 rounded-xl bg-sidebar px-2.5 py-2 text-sm font-bold">
              <Avatar seat={x.seat} name={x.name} />
              <span className="truncate">{x.you ? `${x.name} (you)` : x.name}</span>
              {x.connected === false && <span className="text-[11px] font-semibold text-muted">Not connected</span>}
              {x.host && (
                <span role="img" aria-label="Created the room" title="Created the room" className="ml-auto text-gold">
                  <Crown className="size-4" aria-hidden="true" />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2 text-left">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Rules</h2>
        {p.settings.map((s) => (
          <label key={s.label} className="flex items-center justify-between gap-3 text-sm font-semibold">
            {s.label}
            <select
              value={s.value}
              disabled={!p.host || started}
              onChange={(e) => p.onSetting?.(s.label, e.target.value)}
              className="h-10 max-w-[62%] rounded-lg border border-line-strong bg-sidebar px-2 text-sm text-ink outline-none focus:border-gold disabled:opacity-60"
            >
              {s.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {!p.host && <p className="text-[13px] text-muted">{hostName} picks the rules and starts the game.</p>}
      </section>
      {started ? (
        <p role="status" className="rounded-xl border border-gold/40 px-4 py-3 text-sm font-semibold text-gold">
          {p.waitingFor}
        </p>
      ) : (
        p.host && (
          <Button variant="primary" size="lg" disabled={p.players.length < 2} onClick={p.onStart}>
            Start game
          </Button>
        )
      )}
    </JoinLayout>
  )
}
