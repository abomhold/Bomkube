import { Button } from './Button'

export interface ActionBarProps {
  canUndo: boolean
  canReset: boolean
  canDraw: boolean
  canDone: boolean
  /** Why Done is off, shown beside it. */
  hint?: string | null
  /** "Done" normally; "Send your move" when nobody is online to receive it (move links). */
  doneLabel?: string
  onUndo?: () => void
  onReset?: () => void
  onDraw?: () => void
  onDone?: () => void
}

export function ActionBar(p: ActionBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2.5">
      {p.hint && <p className="w-full text-sm text-muted sm:mr-auto sm:w-auto">{p.hint}</p>}
      <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto">
        <Button variant="outline" disabled={!p.canUndo} onClick={p.onUndo}>
          Undo
        </Button>
        <Button variant="outline" disabled={!p.canReset} onClick={p.onReset}>
          Reset turn
        </Button>
        <Button variant="secondary" disabled={!p.canDraw} onClick={p.onDraw}>
          Draw &amp; pass
        </Button>
        <Button variant="primary" disabled={!p.canDone} onClick={p.onDone} className="min-w-[92px]">
          {p.doneLabel ?? 'Done'}
        </Button>
      </div>
    </div>
  )
}
