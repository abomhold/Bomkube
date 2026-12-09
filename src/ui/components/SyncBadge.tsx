import clsx from 'clsx'
import type { Sync } from '../contract'
import { peerLabel, syncLabel } from '../model/labels'

/** "Synced" / "Syncing…" / "Offline: …". Tap for each connection. */
export function SyncBadge({ sync }: { sync: Sync }) {
  const { text, tone } = syncLabel(sync)
  return (
    <details className="relative">
      <summary
        className={clsx(
          'flex cursor-pointer list-none items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold max-lg:px-1.5 max-lg:text-xs',
          tone === 'ok' && 'text-emerald-300',
          tone === 'busy' && 'text-gold',
          tone === 'bad' && 'bg-danger/15 text-danger',
        )}
      >
        <span
          className={clsx(
            'size-2 rounded-full',
            tone === 'ok' && 'bg-emerald-400',
            tone === 'busy' && 'animate-pulse bg-gold',
            tone === 'bad' && 'bg-danger',
          )}
        />
        <span className="max-lg:max-w-[9rem] max-lg:truncate">{text}</span>
      </summary>
      <div className="absolute top-9 left-0 z-20 w-60 rounded-xl border border-line-strong bg-sidebar p-3 shadow-xl">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">Connections</p>
        {sync.peers.length === 0 && <p className="text-sm text-muted">Nobody else connected</p>}
        <ul className="space-y-1.5">
          {sync.peers.map((p) => (
            <li key={p.name} className="flex justify-between text-sm">
              <span>{p.name}</span>
              <span
                className={clsx(
                  p.state === 'connected' && 'text-emerald-300',
                  p.state === 'connecting' && 'text-gold',
                  p.state === 'lost' && 'text-danger',
                )}
              >
                {peerLabel(p.state)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}
