import clsx from 'clsx'
import { type ReactNode, useState } from 'react'

export interface SidePanelProps {
  chat: ReactNode
  history: ReactNode
  initial?: 'chat' | 'history'
}

/** Chat | History tabs under the players list. */
export function SidePanel({ chat, history, initial = 'chat' }: SidePanelProps) {
  const [tab, setTab] = useState(initial)
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" className="mb-3 flex gap-4 border-b border-line">
        {(['chat', 'history'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={clsx(
              '-mb-px border-b-2 pb-2 text-[11px] font-bold uppercase tracking-[0.14em]',
              tab === t ? 'border-gold text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="flex min-h-0 flex-1 flex-col">
        {tab === 'chat' ? chat : history}
      </div>
    </section>
  )
}
