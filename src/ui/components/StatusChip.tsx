import clsx from 'clsx'
import { useState } from 'react'
import type { Sync } from '../contract'
import { peerLabel, syncLabel } from '../model/labels'

export interface StatusChipProps {
  room: { code: string; hue: number }
  sync: Sync
}

/**
 * Room code and connection state in one chip ("Less clutter", 2). The dot is the
 * connection colour; words appear only when something is wrong. Tap for details.
 */
export function StatusChip({ room, sync }: StatusChipProps) {
  const [open, setOpen] = useState(false)
  const { text, tone } = syncLabel(sync)
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Room ${room.code}, ${text}`}
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[13px] max-lg:px-2 max-lg:text-xs',
          tone === 'bad' ? 'border-danger/50 bg-danger/10' : 'border-line-strong',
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
        <b className="font-mono tracking-wider text-ink">{room.code}</b>
        {tone !== 'ok' && (
          <span className={clsx('max-w-[11rem] truncate', tone === 'bad' ? 'text-danger' : 'text-gold')}>{text}</span>
        )}
      </button>
      {open && (
        <div className="absolute top-9 left-0 z-20 w-64 rounded-xl border border-line-strong bg-sidebar p-3 shadow-xl">
          <p className="flex items-center gap-2 text-sm">
            <span className="size-2 rounded-full" style={{ background: `hsl(${room.hue} 70% 60%)` }} />
            Room <b className="font-mono tracking-wider">{room.code}</b>
          </p>
          <p className="mt-1 text-xs text-muted">Rooms are identified by their link. The code helps tell them apart.</p>
          <p className="mt-3 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">Connections · {text}</p>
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
      )}
    </div>
  )
}
