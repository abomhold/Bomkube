// Icons for the scoreboard and history table. Each renders as an image labelled with its words.
import clsx from 'clsx'
import {
  ArrowRight,
  Ban,
  Crown,
  DoorOpen,
  Download,
  FastForward,
  LayoutGrid,
  Lock,
  type LucideIcon,
  Moon,
  Timer,
  Unlock,
  WifiOff,
} from 'lucide-react'
import type { ActionIconKind, StatusIconKind } from '../model/scoreboard'

const STATUS: Record<StatusIconKind, { Icon: LucideIcon; className: string }> = {
  turn: { Icon: Timer, className: 'text-gold' },
  next: { Icon: ArrowRight, className: 'text-ink' },
  locked: { Icon: Lock, className: 'text-muted' },
  away: { Icon: Moon, className: 'text-gold/80' },
  offline: { Icon: WifiOff, className: 'text-danger' },
  left: { Icon: DoorOpen, className: 'text-muted' },
  leading: { Icon: Crown, className: 'text-gold' },
}

const ACTION: Record<ActionIconKind, { Icon: LucideIcon; className: string }> = {
  played: { Icon: LayoutGrid, className: 'text-emerald-300' },
  opened: { Icon: Unlock, className: 'text-gold' },
  drew: { Icon: Download, className: 'text-muted' },
  passed: { Icon: FastForward, className: 'text-muted' },
  skipped: { Icon: Ban, className: 'text-danger' },
  left: { Icon: DoorOpen, className: 'text-muted' },
}

export function LabelledIcon({ Icon, label, className }: { Icon: LucideIcon; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} title={label} className={clsx('inline-flex', className)}>
      <Icon className="size-4" aria-hidden="true" />
    </span>
  )
}

export function StatusIcon({ kind, label }: { kind: StatusIconKind; label: string }) {
  const s = STATUS[kind]
  return <LabelledIcon Icon={s.Icon} label={label} className={s.className} />
}

export function ActionIcon({ kind, label }: { kind: ActionIconKind; label: string }) {
  const a = ACTION[kind]
  return <LabelledIcon Icon={a.Icon} label={label} className={a.className} />
}
