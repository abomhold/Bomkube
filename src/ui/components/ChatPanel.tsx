import { SendHorizontal } from 'lucide-react'
import { useState } from 'react'
import { avatarColour } from './PlayersList'

export interface ChatLine {
  id: string
  seat: number
  name: string
  text: string
}

export interface ChatPanelProps {
  messages: ChatLine[]
  quick?: string[]
  onSend?: (text: string) => void
}

export function ChatPanel({ messages, quick = ['Nice!', 'Hurry up', 'GG'], onSend }: ChatPanelProps) {
  const [draft, setDraft] = useState('')
  const send = (text: string) => {
    if (!text.trim()) return
    onSend?.(text)
    setDraft('')
  }
  return (
    <>
      <ul className="min-h-[120px] flex-1 space-y-3 overflow-y-auto">
        {messages.map((m) => (
          <li key={m.id}>
            <p className="text-xs font-bold" style={{ color: avatarColour(m.seat) }}>
              {m.name}
            </p>
            <p className="text-[15px] text-ink">{m.text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {quick.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => send(q)}
            className="rounded-full border border-line-strong px-3 py-1 text-[13px] font-semibold hover:bg-line"
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send(draft)
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Say something…"
          aria-label="Chat message"
          className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-page px-3 text-[15px] outline-none focus:border-gold"
        />
        <button
          type="submit"
          aria-label="Send"
          className="grid size-11 place-items-center rounded-xl bg-gold text-page"
        >
          <SendHorizontal className="size-5" />
        </button>
      </form>
    </>
  )
}
