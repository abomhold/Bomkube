import clsx from 'clsx'
import { Smartphone } from 'lucide-react'

/** Phones play in landscape only. In portrait this covers the game screen. The kit shows it in place. */
export function RotatePrompt({ fixed = true }: { fixed?: boolean }) {
  return (
    <div
      role="alert"
      data-testid={fixed ? 'rotate-prompt' : undefined}
      className={clsx(
        'flex-col items-center justify-center gap-5 bg-page px-8 text-center',
        fixed ? 'fixed inset-0 z-50 flex' : 'flex h-80 rounded-2xl border border-line',
      )}
    >
      <Smartphone className="size-14 rotate-90 text-gold" aria-hidden="true" />
      <div className="space-y-2">
        <p className="text-xl font-extrabold">Turn your phone sideways</p>
        <p className="text-sm text-muted">
          The table needs the width. If it doesn't turn, check your phone's rotation lock.
        </p>
      </div>
    </div>
  )
}
