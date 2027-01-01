export const LONG_DRAFT = 120;
export const LONG_REPLY = 360;
export const HISTORY_GAP = 32;

export function draftChange(previous: string, next: string) {
  return { waiting: next.trim().length >= LONG_DRAFT, removed: Math.max(0, previous.length - next.length) };
}

export class DeleteSequence {
  private count = 0;
  private lastEdit = -Infinity;
  private lastBurst = -Infinity;

  edit(removed: number, now: number) {
    if (!removed || now - this.lastEdit > 350) this.count = 0;
    this.lastEdit = now;
    this.count += removed;
    if (this.count < 12 || now - this.lastBurst < 650) return false;
    this.count = 0;
    this.lastBurst = now;
    return true;
  }
}

export const REACTIONS = {
  scan: { priority: 10, duration: 1100 },
  hang: { priority: 20, duration: 850 },
  keyboard: { priority: 30, duration: 520 },
  peek: { priority: 40, duration: 1150 },
  response: { priority: 50, duration: 0 },
  pause: { priority: 60, duration: 700 },
} as const;

export type Reaction = keyof typeof REACTIONS;
export type StageReaction = Exclude<Reaction, "response">;

export function canInterrupt(active: Reaction | null, next: Reaction) {
  return active === null || REACTIONS[next].priority > REACTIONS[active].priority;
}

export class TapSequence {
  private taps: number[] = [];
  private lastPeek = -Infinity;

  tap(now: number) {
    if (now - this.lastPeek < 2400) return false;
    this.taps = this.taps.filter((time) => now - time <= 650);
    this.taps.push(now);
    if (this.taps.length < 3) return false;
    this.taps = [];
    this.lastPeek = now;
    return true;
  }
}

export function isDownwardPull(dx: number, dy: number, elapsed: number) {
  return elapsed < 650 && dy >= 64 && dy > Math.abs(dx) * 1.7;
}
