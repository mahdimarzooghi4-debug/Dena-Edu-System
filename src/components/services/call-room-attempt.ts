/** One join owns its room and async work. Cancelled work cannot start another
 * step, and late completion is disposed again (e.g. a delayed device prompt). */
export class CallRoomAttempt<T> {
  private readonly controller = new AbortController();
  private resource: T | null = null;

  constructor(private readonly dispose: (room: T) => void) {}

  get active() { return !this.controller.signal.aborted; }
  get signal() { return this.controller.signal; }
  get room() { return this.resource; }

  setRoom(room: T) {
    if (this.resource) throw new Error("Call room already assigned");
    this.resource = room;
    if (!this.active) this.dispose(room);
  }

  cancel() {
    if (!this.active) return;
    this.controller.abort();
    if (this.resource) this.dispose(this.resource);
  }

  async step<R>(operation: () => Promise<R>): Promise<R> {
    this.signal.throwIfAborted();
    try {
      const result = await operation();
      this.signal.throwIfAborted();
      return result;
    } finally {
      if (!this.active && this.resource) this.dispose(this.resource);
    }
  }
}
