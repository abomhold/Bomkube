// The joining screens for play without a relay (docs/ui.md, "Joining without a relay").
// One rule everywhere: open the link you were sent, and the app shows one big button for
// what to send back. These are presentational: the transport will supply the callbacks.

import { AppWindow, Check, ClipboardPaste, Copy, QrCode, ScanLine, Share2, WifiOff } from 'lucide-react'
import { Button } from '../../components/Button'
import { clock } from '../../model/labels'
import { JoinLayout, Ring, Title } from './JoinLayout'

export type JoinMode = 'join' | 'rejoin'

interface LinkActions {
  onShare?: () => void
  onCopy?: () => void
  onShowQr?: () => void
}

function SendButtons({ label, onShare, onCopy, onShowQr }: LinkActions & { label: string }) {
  return (
    <div className="flex flex-col gap-3">
      <Button variant="primary" size="lg" onClick={onShare}>
        <Share2 className="size-5" aria-hidden="true" />
        {label}
      </Button>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={onCopy}>
          <Copy className="size-4" aria-hidden="true" /> Copy
        </Button>
        <Button variant="outline" onClick={onShowQr}>
          <QrCode className="size-4" aria-hidden="true" /> Show QR
        </Button>
      </div>
    </div>
  )
}

/** Step 1: the joiner opened the room link. */
export function AskToJoin(
  p: LinkActions & { mode: JoinMode; room: string; name: string; onName?: (name: string) => void },
) {
  const again = p.mode === 'rejoin'
  return (
    <JoinLayout room={p.room}>
      <Title sub="Send this to someone in the game. They'll send you a link back.">
        {again ? 'Rejoin the game' : 'Ask to join'}
      </Title>
      <label className="text-left text-sm font-semibold text-muted">
        Your name
        <input
          value={p.name}
          onChange={(e) => p.onName?.(e.target.value)}
          className="mt-1.5 block h-12 w-full rounded-xl border border-line-strong bg-sidebar px-4 text-base text-ink outline-none focus:border-gold"
        />
      </label>
      <SendButtons label={again ? 'Send rejoin request' : 'Send join request'} {...p} />
    </JoinLayout>
  )
}

/** After step 1: waiting for someone to let you in. */
export function WaitingToJoin(p: {
  mode: JoinMode
  room: string
  /** Seconds the request is still good for. */
  left: number
  total: number
  onNewRequest?: () => void
  onPaste?: () => void
  onScan?: () => void
}) {
  const expired = p.left <= 0
  return (
    <JoinLayout room={p.room}>
      <Title
        sub={expired ? 'Requests only last a few minutes.' : 'Keep this tab open. When their link arrives, open it.'}
      >
        {expired ? 'Your request ran out' : `Waiting for someone to let you ${p.mode === 'rejoin' ? 'back ' : ''}in`}
      </Title>
      <Ring left={p.left} total={p.total}>
        {expired ? '0:00' : clock(p.left * 1000)}
      </Ring>
      {expired && (
        <Button variant="primary" size="lg" onClick={p.onNewRequest}>
          Make a new request
        </Button>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={p.onPaste}>
          <ClipboardPaste className="size-4" aria-hidden="true" /> Paste link
        </Button>
        <Button variant="outline" onClick={p.onScan}>
          <ScanLine className="size-4" aria-hidden="true" /> Scan
        </Button>
      </div>
      <p className="text-sm text-muted">Chat app opened the link in its own browser? Copy it and tap Paste link.</p>
    </JoinLayout>
  )
}

/** Step 2: a member opened the join request. */
export function LetIn(p: LinkActions & { mode: JoinMode; room: string; name: string; onIgnore?: () => void }) {
  return (
    <JoinLayout room={p.room}>
      <Title sub={`${p.name} asked to ${p.mode === 'rejoin' ? 'rejoin' : 'join'} your game.`}>
        Let {p.name} {p.mode === 'rejoin' ? 'back in' : 'in'}?
      </Title>
      <SendButtons label={`Send ${p.name} the welcome link`} {...p} />
      <Button variant="ghost" onClick={p.onIgnore}>
        Not now
      </Button>
    </JoinLayout>
  )
}

/** Step 3: the joiner opened the welcome link in a new tab. */
export function ConnectedGoBack({ room }: { room: string }) {
  return (
    <JoinLayout room={room}>
      <div className="mx-auto grid size-20 place-items-center rounded-full bg-emerald-500/15 text-emerald-300">
        <Check className="size-10" aria-hidden="true" />
      </div>
      <Title sub="You can close this tab.">Connected. Go back to your game tab</Title>
    </JoinLayout>
  )
}

export interface JoinStep {
  label: string
  state: 'done' | 'active' | 'todo'
  detail?: string
}

/** Step 4, automatic: "Connecting you to the others… 3 of 5", loading, verifying. */
export function Joining({ room, steps }: { room: string; steps: JoinStep[] }) {
  return (
    <JoinLayout room={room}>
      <Title>Joining the game</Title>
      <ol className="space-y-3 text-left">
        {steps.map((s) => (
          <li key={s.label} className="flex items-center gap-3 rounded-xl bg-sidebar px-4 py-3">
            <span
              className={
                s.state === 'done'
                  ? 'grid size-6 place-items-center rounded-full bg-emerald-500 text-page'
                  : s.state === 'active'
                    ? 'size-6 animate-spin rounded-full border-[3px] border-gold border-t-transparent'
                    : 'size-6 rounded-full border-2 border-line-strong'
              }
            >
              {s.state === 'done' && <Check className="size-4" aria-hidden="true" />}
            </span>
            <span className={s.state === 'todo' ? 'flex-1 text-muted' : 'flex-1'}>{s.label}</span>
            {s.detail && <span className="text-sm text-muted tabular-nums">{s.detail}</span>}
          </li>
        ))}
      </ol>
    </JoinLayout>
  )
}

/** A direct connection failed. */
export function JoinFailed(p: { room: string; name: string; onRetry?: () => void; onAskOther?: () => void }) {
  return (
    <JoinLayout room={p.room}>
      <div className="mx-auto grid size-20 place-items-center rounded-full bg-danger/15 text-danger">
        <WifiOff className="size-9" aria-hidden="true" />
      </div>
      <Title sub="Try Wi-Fi instead of mobile data, or ask someone else to let you in.">
        Couldn't connect to {p.name} directly
      </Title>
      <Button variant="primary" size="lg" onClick={p.onRetry}>
        Try again
      </Button>
      <Button variant="outline" onClick={p.onAskOther}>
        Ask someone else
      </Button>
    </JoinLayout>
  )
}

/** This browser already has the room open in another tab, which is the one that plays. */
export function RoomOpenElsewhere({ room, letIn = false }: { room: string; letIn?: boolean | undefined }) {
  return (
    <JoinLayout room={room}>
      <div className="mx-auto grid size-20 place-items-center rounded-full bg-gold/15 text-gold">
        <AppWindow className="size-9" aria-hidden="true" />
      </div>
      <Title
        sub={letIn ? 'Switch to that tab to let them in.' : 'Switch to that tab. Only one tab can play in a room.'}
      >
        This room is open in another tab
      </Title>
    </JoinLayout>
  )
}

/** A welcome link opened where no tab is waiting for it, e.g. a chat app's own browser. */
export function PassLinkBack({ room, onCopy }: { room: string; onCopy?: (() => void) | undefined }) {
  return (
    <JoinLayout room={room}>
      <Title sub="No tab in this browser asked to join. Copy the link, go to the tab that did, and tap Paste link.">
        Paste this into your waiting tab
      </Title>
      <Button variant="primary" size="lg" onClick={onCopy}>
        <Copy className="size-5" aria-hidden="true" /> Copy link
      </Button>
    </JoinLayout>
  )
}

/** Shown before closing or refreshing during a live game. */
export const LEAVE_WARNING = "You'll need a new link from someone to get back in."
