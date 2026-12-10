import { RotateCcw, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from './Button'

export interface ActionBarProps {
  canUndo: boolean
  canReset: boolean
  canDraw: boolean
  canDone: boolean
  /** Why Done is off, shown beside it. Only after the player has moved a tile. */
  hint?: string | null
  /** "Done" normally; "Send your move" when nobody is online to receive it (move links). */
  doneLabel?: string
  onUndo?: () => void
  onReset?: () => void
  onDraw?: () => void
  onDone?: () => void
}

/** How long "Tap again to draw" stays up before the button goes back. */
export const DRAW_CONFIRM_MS = 3000

/**
 * Undo and Reset turn as icon buttons; Draw & pass and Done keep their words ("Less clutter", 5).
 * Draw & pass ends the turn and can't be taken back, so it needs a second tap ("Design pass 2", 7).
 */
export function ActionBar(p: ActionBarProps) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), DRAW_CONFIRM_MS)
    return () => clearTimeout(t)
  }, [armed])
  if (armed && !p.canDraw) setArmed(false)
  return (
    <div className="flex items-center justify-end gap-2.5 max-lg:w-[176px] max-lg:shrink-0 max-lg:flex-col max-lg:items-stretch max-lg:justify-end max-lg:gap-1.5">
      {p.hint && (
        <p className="mr-auto text-sm text-danger max-lg:mr-0 max-lg:text-xs max-lg:leading-tight">{p.hint}</p>
      )}
      <div className="flex gap-2.5 max-lg:grid max-lg:grid-cols-2 max-lg:gap-1.5 max-lg:[&>button]:h-10 max-lg:[&>button]:px-1.5 max-lg:[&>button]:text-[13px]">
        <IconButton label="Undo" disabled={!p.canUndo} onClick={p.onUndo}>
          <Undo2 className="size-5" aria-hidden="true" />
        </IconButton>
        <IconButton label="Reset turn" disabled={!p.canReset} onClick={p.onReset}>
          <RotateCcw className="size-5" aria-hidden="true" />
        </IconButton>
        {armed ? (
          <Button
            variant="secondary"
            aria-label="Confirm draw and pass"
            className="ring-2 ring-gold max-lg:text-xs! max-lg:leading-[1.1] max-lg:whitespace-normal"
            onClick={() => {
              setArmed(false)
              p.onDraw?.()
            }}
          >
            Tap again to draw
          </Button>
        ) : (
          <Button variant="secondary" disabled={!p.canDraw} onClick={() => setArmed(true)}>
            Draw &amp; pass
          </Button>
        )}
        <Button variant="primary" disabled={!p.canDone} onClick={p.onDone} className="lg:min-w-[92px]">
          {p.doneLabel ?? 'Done'}
        </Button>
      </div>
    </div>
  )
}

function IconButton(p: { label: string; disabled: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <Button
      variant="outline"
      aria-label={p.label}
      title={p.label}
      disabled={p.disabled}
      onClick={p.onClick}
      size="icon"
      className="max-lg:w-auto"
    >
      {p.children}
    </Button>
  )
}
