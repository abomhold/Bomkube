import clsx from 'clsx'
import { AlertTriangle, History, Info, Vote, X } from 'lucide-react'
import type { ReactNode } from 'react'

export type BannerTone = 'vote' | 'info' | 'warn'

export interface BannerProps {
  tone: BannerTone
  text: string
  /** Buttons on the right, e.g. Skip / Wait for a vote. */
  actions?: ReactNode | undefined
  onDismiss?: (() => void) | undefined
}

const ICONS = { vote: Vote, info: Info, warn: AlertTriangle, history: History }

/** One-line notice above the table: skip votes, skipped turns, history changes. */
export function Banner({ tone, text, actions, onDismiss }: BannerProps) {
  const Icon = ICONS[tone]
  return (
    <div
      role="status"
      className={clsx(
        'flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 text-sm max-lg:gap-2 max-lg:px-2.5 max-lg:py-1.5 max-lg:text-xs',
        tone === 'vote' && 'border-gold/50 bg-gold/10 text-ink',
        tone === 'info' && 'border-line-strong bg-sidebar text-ink',
        tone === 'warn' && 'border-danger/50 bg-danger/10 text-ink',
      )}
    >
      <Icon className={clsx('size-4 shrink-0', tone === 'warn' ? 'text-danger' : 'text-gold')} aria-hidden="true" />
      <p className="min-w-0 flex-1">{text}</p>
      {actions}
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-muted hover:text-ink">
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}
