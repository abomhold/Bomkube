import type { ReactNode } from 'react'

export function Section({
  id,
  title,
  note,
  children,
}: {
  id: string
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-16 space-y-4 border-t border-line py-8">
      <div>
        <h2 className="text-xl font-extrabold">{title}</h2>
        {note && <p className="mt-1 max-w-2xl text-sm text-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

/** A labelled example. */
export function Example({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <figure className={className}>
      <figcaption className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{label}</figcaption>
      {children}
    </figure>
  )
}

/** A whole screen in a phone-sized frame, plus a link to open it full size. */
export function PhoneFrame({ hash, label }: { hash: string; label: string }) {
  return (
    <figure className="w-[300px] shrink-0">
      <figcaption className="mb-2 flex justify-between text-xs font-bold uppercase tracking-wider text-muted">
        {label}
        <a href={hash} target="_blank" rel="noreferrer" className="text-gold normal-case">
          Open ↗
        </a>
      </figcaption>
      <div className="h-[600px] w-[300px] overflow-hidden rounded-[28px] border-4 border-line-strong bg-page">
        {/* 375 px wide inside, scaled to fit the 300 px frame */}
        <iframe title={label} src={hash} loading="lazy" className="h-[750px] w-[375px] origin-top-left scale-[0.8]" />
      </div>
    </figure>
  )
}
