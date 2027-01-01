/**
 * Lightweight concurrency bulkhead protecting upstream AI quotas and Node memory
 * when 200+ users hit the service simultaneously.
 */
export class ConcurrencyBulkhead {
  private active = 0;

  constructor(private readonly maxConcurrent: number) {}

  get inFlight(): number {
    return this.active;
  }

  tryAcquire(): boolean {
    if (this.active >= this.maxConcurrent) return false;
    this.active += 1;
    return true;
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
  }
}
