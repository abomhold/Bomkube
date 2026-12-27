import { afterEach, describe, expect, it } from 'vitest'
import { type Bus, broadcastBus, HandoffServer, handOff, type PendingStore, putPending, takePending } from './handoff'

const SECRET = 'aa'.repeat(16)
const OTHER = 'bb'.repeat(16)

function memory(): PendingStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

/** A timer the test fires by hand, so nothing waits on a real clock. */
function manualTimer() {
  const jobs: (() => void)[] = []
  return {
    after: (_ms: number, fn: () => void) => void jobs.push(fn),
    fire: () => {
      for (const f of jobs.splice(0)) f()
    },
  }
}

const open: Bus[] = []
const bus = (name = 'bomkube-room-TEST') => {
  const b = broadcastBus(name)
  open.push(b)
  return b
}
afterEach(() => {
  for (const b of open.splice(0)) b.close()
})
const tick = () =>
  new Promise<void>((r) => {
    setTimeout(r, 20)
  })

describe('handing a link to the room tab', () => {
  it('a request comes back with the welcome code the room tab made, with the name it carried', async () => {
    const store = memory()
    const seen: string[] = []
    const server = new HandoffServer(bus(), store, SECRET, {
      request: async (code, name) => {
        seen.push(`${code}:${name}`)
        return 'welcome-1'
      },
      welcome: () => false,
    })
    const reply = await handOff(bus(), store, manualTimer(), {
      t: 'request',
      secret: SECRET,
      code: 'req-1',
      name: 'Sam',
    })
    expect(reply).toEqual({ t: 'answer', code: 'welcome-1' })
    expect(seen).toEqual(['req-1:Sam'])
    expect([...store.data.keys()]).toEqual([])
    server.close()
  })

  it('a welcome is acknowledged when the room tab takes it', async () => {
    const store = memory()
    const took: string[] = []
    new HandoffServer(bus(), store, SECRET, {
      request: async () => null,
      welcome: (code) => {
        took.push(code)
        return true
      },
    })
    expect(await handOff(bus(), store, manualTimer(), { t: 'welcome', secret: SECRET, code: 'w-1' })).toEqual({
      t: 'ack',
    })
    expect(took).toEqual(['w-1'])
  })

  it('gives up when nobody answers, and leaves the link for a room tab that is asleep', async () => {
    const store = memory()
    const timer = manualTimer()
    const pending = handOff(bus(), store, timer, { t: 'welcome', secret: SECRET, code: 'w-2' })
    await tick()
    timer.fire()
    expect(await pending).toBeNull()
    expect(store.data.size).toBe(1)

    // The room tab wakes up and checks.
    const took: string[] = []
    const server = new HandoffServer(bus(), store, SECRET, {
      request: async () => null,
      welcome: (code) => {
        took.push(code)
        return true
      },
    })
    server.check()
    await tick()
    expect(took).toEqual(['w-2'])
    expect(store.data.size).toBe(0)
    server.check()
    expect(took).toEqual(['w-2'])
  })

  it('a new tab can take the waiting link back and put it back for a sleeping room tab', async () => {
    const store = memory()
    const timer = manualTimer()
    const p = handOff(bus(), store, timer, { t: 'request', secret: SECRET, code: 'req-9', name: 'Ana' })
    await tick()
    timer.fire()
    expect(await p).toBeNull()
    const raw = takePending(store, SECRET)
    expect(raw).not.toBeNull()
    expect(store.data.size).toBe(0)
    putPending(store, SECRET, raw ?? '')
    const got: string[] = []
    const server = new HandoffServer(bus(), store, SECRET, {
      request: async (c, name, late) => {
        got.push(`${c}:${name}:${late}`)
        return 'w'
      },
      welcome: () => false,
    })
    server.check()
    await tick()
    expect(got).toEqual(['req-9:Ana:true'])
  })

  it("ignores another room's links and anything malformed", async () => {
    const store = memory()
    const calls: string[] = []
    new HandoffServer(bus(), store, SECRET, {
      request: async (c) => {
        calls.push(c)
        return 'w'
      },
      welcome: (c) => {
        calls.push(c)
        return true
      },
    })
    const raw = bus()
    raw.post({ t: 'request', id: 'x', secret: SECRET })
    raw.post({ t: 'welcome', id: 'y', secret: SECRET, code: 'ok', extra: 1 })
    raw.post('junk')
    const timer = manualTimer()
    const other = handOff(bus(), store, timer, { t: 'request', secret: OTHER, code: 'theirs', name: '' })
    await tick()
    timer.fire()
    expect(await other).toBeNull()
    expect(calls).toEqual([])
  })

  it('a welcome the room tab does not recognise is not acknowledged', async () => {
    const store = memory()
    new HandoffServer(bus(), store, SECRET, { request: async () => null, welcome: () => false })
    const timer = manualTimer()
    const p = handOff(bus(), store, timer, { t: 'welcome', secret: SECRET, code: 'stale' })
    await tick()
    timer.fire()
    expect(await p).toBeNull()
  })
})
