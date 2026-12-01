/** Collapses concurrent identical work (e.g. a double-clicked question) into one upstream call. */
export class SingleFlight<T> {
  private inflight = new Map<string, Promise<T>>()

  run(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key)
    if (existing) return existing
    const p = fn().finally(() => this.inflight.delete(key))
    this.inflight.set(key, p)
    return p
  }
}
