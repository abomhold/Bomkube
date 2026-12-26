// Splitting what one peer sends another into messages that fit the wire's limits
// (net.md, "The first online build" › "Wire messages").

import { MAX_BATCH_EVENTS, MAX_HAVE_IDS, type WireMessage } from '../wire/wire'

/** An `events` message stops before this many bytes of JSON, well under the 64 KB cap. */
export const BATCH_BYTES = 60 * 1024

type Have = Extract<WireMessage, { t: 'have' }>
type Events = Extract<WireMessage, { t: 'events' }>

/** The IDs as `have` messages of at most 900, with `more` on every one but the last. */
export function haveMessages(ids: readonly string[]): Have[] {
  const out: Have[] = []
  for (let i = 0; i < ids.length || out.length === 0; i += MAX_HAVE_IDS) {
    out.push({ t: 'have', ids: ids.slice(i, i + MAX_HAVE_IDS), more: i + MAX_HAVE_IDS < ids.length })
  }
  return out
}

const utf8 = new TextEncoder()
// `{"t":"events","events":[` and `]}`, plus a comma per event.
const ENVELOPE = 26

/** The events, in order, as `events` messages of at most 32 events and 60 KB. */
export function eventBatches(events: readonly unknown[]): Events[] {
  const out: Events[] = []
  let batch: unknown[] = []
  let bytes = ENVELOPE
  for (const e of events) {
    const size = utf8.encode(JSON.stringify(e)).length + 1
    if (batch.length > 0 && (batch.length === MAX_BATCH_EVENTS || bytes + size > BATCH_BYTES)) {
      out.push({ t: 'events', events: batch })
      batch = []
      bytes = ENVELOPE
    }
    batch.push(e)
    bytes += size
  }
  if (batch.length > 0) out.push({ t: 'events', events: batch })
  return out
}
