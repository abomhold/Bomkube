import type { ReactNode } from 'react'
import { Logo } from '../../components/Header'

/** Full-screen shell for the joining screens: logo, one card, room code. Phone first. */
export function JoinLayout({ children, room }: { children: ReactNode; room?: string | undefined }) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-5 py-8">
      <div className="flex w-full max-w-sm items-center justify-between">
        <Logo />
        {room && (
          <span className="text-[13px] text-muted">
            Room <b className="font-mono tracking-wider text-ink">{room}</b>
          </span>
        )}
      </div>
      <div className="flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-8 text-center">{children}</div>
    </div>
  )
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="space-y-2">
      <h1 className="text-[28px] leading-tight font-extrabold">{children}</h1>
      {sub && <p className="text-[15px] text-muted">{sub}</p>}
    </div>
  )
}

/** A countdown ring: how long a join request is still good. */
export function Ring({ left, total, children }: { left: number; total: number; children?: ReactNode }) {
  const r = 52
  const c = 2 * Math.PI * r
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0
  return (
    <div className="relative mx-auto size-36">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-line-strong)" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--color-gold)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          className="transition-[stroke-dashoffset] duration-1000"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-lg font-bold">{children}</div>
    </div>
  )
}
