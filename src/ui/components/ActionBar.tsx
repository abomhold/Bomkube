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
    <div className="flex flex-wrap items-center justify-end gap-2.5 max-lg:w-[188px] max-lg:shrink-0 max-lg:flex-col max-lg:items-stretch max-lg:justify-end max-lg:gap-1.5">
      {p.hint && <p className="text-sm text-muted lg:mr-auto max-lg:text-xs max-lg:leading-tight">{p.hint}</p>}
      <div className="flex gap-2.5 max-lg:grid max-lg:grid-cols-2 max-lg:gap-1.5 max-lg:[&>button]:h-9 max-lg:[&>button]:px-1.5 max-lg:[&>button]:text-[13px]">
        <Button variant="outline" disabled={!p.canUndo} onClick={p.onUndo}>
          Undo
        </Button>
        <Button variant="outline" disabled={!p.canReset} onClick={p.onReset}>
          Reset turn
        </Button>
        <Button variant="secondary" disabled={!p.canDraw} onClick={p.onDraw}>
          Draw &amp; pass
        </Button>
        <Button variant="primary" disabled={!p.canDone} onClick={p.onDone} className="lg:min-w-[92px]">
          {p.doneLabel ?? 'Done'}
        </Button>
      </div>
    </div>
  )
}
