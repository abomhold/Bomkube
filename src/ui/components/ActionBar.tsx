import clsx from 'clsx'
import { RotateCcw, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from './Button'

export interface ActionBarProps {
  canUndo: boolean
  canReset: boolean
  canDraw: boolean
  canDone: boolean
  /** Why Done is off, shown beside it. Only after the player has moved a tile. */
  hint?: string | null | undefined
  /** "Done" normally; "Send your move" when nobody is online to receive it (move links). */
  doneLabel?: string | undefined
  /** Phones: a narrow column, Draw & pass above Done (AC-UI-5). */
  stacked?: boolean | undefined
  onUndo?: (() => void) | undefined
  onReset?: (() => void) | undefined
  onDraw?: (() => void) | undefined
  onDone?: (() => void) | undefined
}

/** How long "Tap again to draw" stays up before the button goes back. */
export const DRAW_CONFIRM_MS = 3000

/**
 * Undo and Reset turn as icon buttons; Draw & pass and Done keep their words (AC-UI-21).
 * Draw & pass ends the turn and can't be taken back, so it needs a second tap (AC-UI-31).
 */
export function ActionBar(p: ActionBarProps) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), DRAW_CONFIRM_MS)
    return () => clearTimeout(t)
  }, [armed])
  if (armed && !p.canDraw) setArmed(false)
  const small = p.stacked ? 'h-10! w-auto!' : undefined
  const big = p.stacked ? 'col-span-2 h-12! px-1.5! text-sm! leading-[1.1] whitespace-normal!' : undefined
  return (
    <div className={clsx('flex gap-2.5', p.stacked ? 'flex-col gap-1.5' : 'items-center justify-end')}>
      {p.hint && (
        <p className={clsx('text-danger', p.stacked ? 'text-xs leading-tight' : 'mr-auto text-sm')}>{p.hint}</p>
      )}
      <div className={p.stacked ? 'grid grid-cols-2 gap-1.5' : 'flex gap-2.5'}>
        <IconButton label="Undo" className={small} disabled={!p.canUndo} onClick={p.onUndo}>
          <Undo2 className="size-5" aria-hidden="true" />
        </IconButton>
        <IconButton label="Reset turn" className={small} disabled={!p.canReset} onClick={p.onReset}>
          <RotateCcw className="size-5" aria-hidden="true" />
        </IconButton>
        {armed ? (
          <Button
            variant="secondary"
            aria-label="Confirm draw and pass"
            className={clsx('ring-2 ring-gold', big)}
            onClick={() => {
              setArmed(false)
              p.onDraw?.()
            }}
          >
            Tap again to draw
          </Button>
        ) : (
          <Button variant="secondary" className={big} disabled={!p.canDraw} onClick={() => setArmed(true)}>
            Draw &amp; pass
          </Button>
        )}
        <Button variant="primary" disabled={!p.canDone} onClick={p.onDone} className={big ?? 'min-w-[92px]'}>
          {p.doneLabel ?? 'Done'}
        </Button>
      </div>
    </div>
  )
}

function IconButton(p: {
  label: string
  disabled: boolean
  className?: string | undefined
  onClick?: (() => void) | undefined
  children: React.ReactNode
}) {
  return (
    <Button
      variant="outline"
      aria-label={p.label}
      title={p.label}
      disabled={p.disabled}
      onClick={p.onClick}
      size="icon"
      className={p.className}
    >
      {p.children}
    </Button>
  )
}
