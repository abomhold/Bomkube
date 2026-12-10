// Virtual time and a seeded random source for the simulator. Nothing here
// reads a real clock or Math.random, so every run is reproducible from its seed.

/** mulberry32: small, fast, good enough for simulation schedules. */
export class Rng {
  private s: number
  constructor(seed: number) {
    this.s = seed >>> 0
  }
  /** Uniform in [0, 1). */
  float(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  /** Uniform integer in [lo, hi]. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.float() * (hi - lo + 1))
  }
  chance(p: number): boolean {
    return this.float() < p
  }
  pick<T>(xs: readonly T[]): T {
    return xs[this.int(0, xs.length - 1)]!
  }
}

interface Job {
  time: number
  seq: number
  fn: () => void
}

/** A discrete-event clock: jobs run in time order, ties in the order they were scheduled. */
export class Clock {
  now = 0
  private heap: Job[] = []
  private seq = 0

  at(time: number, fn: () => void): void {
    this.push({ time: Math.max(time, this.now), seq: this.seq++, fn })
  }

  after(delay: number, fn: () => void): void {
    this.at(this.now + delay, fn)
  }

  /** Runs jobs up to and including `until`, then sets the clock to `until`. Returns jobs run. */
  runUntil(until: number, maxJobs = 5_000_000): number {
    let n = 0
    while (this.heap.length > 0 && this.heap[0]!.time <= until) {
      if (++n > maxJobs) throw new Error('simulation did not settle')
      const job = this.pop()
      this.now = job.time
      job.fn()
    }
    this.now = Math.max(this.now, until)
    return n
  }

  pending(): number {
    return this.heap.length
  }

  private less(a: Job, b: Job): boolean {
    return a.time < b.time || (a.time === b.time && a.seq < b.seq)
  }

  private push(job: Job): void {
    const h = this.heap
    h.push(job)
    let i = h.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (!this.less(h[i]!, h[p]!)) break
      ;[h[i], h[p]] = [h[p]!, h[i]!]
      i = p
    }
  }

  private pop(): Job {
    const h = this.heap
    const top = h[0]!
    const last = h.pop()!
    if (h.length > 0) {
      h[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < h.length && this.less(h[l]!, h[m]!)) m = l
        if (r < h.length && this.less(h[r]!, h[m]!)) m = r
        if (m === i) break
        ;[h[i], h[m]] = [h[m]!, h[i]!]
        i = m
      }
    }
    return top
  }
}
