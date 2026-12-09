import { Banner } from '../components/Banner'
import { Button } from '../components/Button'
import type { Notice } from '../contract'
import { noticeText } from '../model/labels'

export interface NoticesProps {
  notices: Notice[]
  rebased: boolean
  nameOf: (seat: number) => string
  onVote?: (id: string, yes: boolean) => void
  onDismiss?: (id: string) => void
  onDismissRebased?: () => void
}

/** The banners above the table, one per notice. */
export function Notices({ notices, rebased, nameOf, onVote, onDismiss, onDismissRebased }: NoticesProps) {
  const all: Notice[] = rebased ? [...notices, { id: 'local-rebased', kind: 'rebased' }] : notices
  if (all.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {all.map((n) => {
        const text = noticeText(n, nameOf)
        const dismiss = n.id === 'local-rebased' ? onDismissRebased : () => onDismiss?.(n.id)
        if (n.kind === 'skip-vote')
          return (
            <Banner
              key={n.id}
              tone="vote"
              text={text}
              actions={
                n.myVote === null ? (
                  <span className="flex gap-2">
                    <Button size="sm" variant="primary" onClick={() => onVote?.(n.id, true)}>
                      Skip
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onVote?.(n.id, false)}>
                      Wait
                    </Button>
                  </span>
                ) : (
                  <span className="text-muted">You voted {n.myVote ? 'skip' : 'wait'}</span>
                )
              }
            />
          )
        const tone = n.kind === 'connect-failed' || n.kind === 'history-changed' ? 'warn' : 'info'
        return <Banner key={n.id} tone={tone} text={text} onDismiss={dismiss} />
      })}
    </div>
  )
}
