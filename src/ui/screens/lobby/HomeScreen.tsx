// Home: your name, Create room, and the rooms this device has been in (docs/ui.md, "Design pass 2", 9).
// Presentational: the app supplies the data and the callbacks.

import { ChevronRight, Plus } from 'lucide-react'
import { Button } from '../../components/Button'
import { JoinLayout, Title } from '../join/JoinLayout'

export interface RecentRoom {
  /** The room's four-character fingerprint and badge hue (model/room.ts). */
  code: string
  hue: number
  /** "Maya, Jordan, Sam". */
  players: string
  /** "Your turn", "2 h ago", "Finished yesterday". */
  when: string
  yourTurn?: boolean
}

export function HomeScreen(p: {
  name: string
  recent: RecentRoom[]
  onName?: (name: string) => void
  onCreate?: () => void
  onOpen?: (code: string) => void
}) {
  return (
    <JoinLayout>
      <Title sub="No account and no server. To join a game, open the link a friend sent you.">Play with friends</Title>
      <label className="text-left text-sm font-semibold text-muted">
        Your name
        <input
          value={p.name}
          onChange={(e) => p.onName?.(e.target.value)}
          maxLength={20}
          className="mt-1.5 block h-12 w-full rounded-xl border border-line-strong bg-sidebar px-4 text-base text-ink outline-none focus:border-gold"
        />
      </label>
      <Button variant="primary" size="lg" disabled={p.name.trim() === ''} onClick={p.onCreate}>
        <Plus className="size-5" aria-hidden="true" />
        Create room
      </Button>
      {p.recent.length > 0 && (
        <section className="text-left">
          <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Recent rooms</h2>
          <ul aria-label="Recent rooms" className="space-y-2">
            {p.recent.map((r) => (
              <li key={r.code}>
                <button
                  type="button"
                  onClick={() => p.onOpen?.(r.code)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line-strong bg-sidebar px-3 py-2.5 text-left hover:bg-line"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: `hsl(${r.hue} 70% 60%)` }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-sm font-bold tracking-wider">{r.code}</span>
                    <span className="block truncate text-[13px] text-muted">{r.players}</span>
                  </span>
                  <span className={r.yourTurn ? 'text-[13px] font-bold text-gold' : 'text-[13px] text-muted'}>
                    {r.when}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </JoinLayout>
  )
}
