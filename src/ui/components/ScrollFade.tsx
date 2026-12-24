import clsx from 'clsx'
import { type HTMLAttributes, type Ref, useCallback, useState } from 'react'
import { type Fade, scrollFade } from '../model/scroll'

export interface ScrollFadeProps extends HTMLAttributes<HTMLDivElement> {
  /** Extra ref to the scrolling element, e.g. a drop target. */
  innerRef?: Ref<HTMLDivElement>
  'data-testid'?: string
}

/** A vertically scrolling box whose top or bottom edge fades while there is more that way (AC-UI-16). */
export function ScrollFade({ innerRef, className, ...rest }: ScrollFadeProps) {
  const [fade, setFade] = useState<Fade>('none')
  const watch = useCallback(
    (el: HTMLDivElement) => {
      const measure = () => setFade(scrollFade(el.scrollTop, el.clientHeight, el.scrollHeight))
      // The box can resize, and its content can grow or shrink inside it.
      const size = new ResizeObserver(measure)
      const content = new MutationObserver(measure)
      size.observe(el)
      content.observe(el, { childList: true, subtree: true })
      el.addEventListener('scroll', measure, { passive: true })
      measure()
      if (typeof innerRef === 'function') innerRef(el)
      else if (innerRef) innerRef.current = el
      return () => {
        size.disconnect()
        content.disconnect()
        el.removeEventListener('scroll', measure)
        if (typeof innerRef === 'function') innerRef(null)
        else if (innerRef) innerRef.current = null
      }
    },
    [innerRef],
  )
  return <div ref={watch} data-fade={fade} className={clsx('scroll-fade overflow-y-auto', className)} {...rest} />
}
