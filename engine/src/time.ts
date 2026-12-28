// A scene's clock. Stages have no loop of their own: they have things done `after` a while.
// Scenes run on real time; tests and scenes played again on held time, which only moves when told.

export interface Time {
  /** Seconds since the start. */
  now(): number;
  after(seconds: number, what: () => void): () => void;
  stop(): void;
}

interface Waiting { at: number; order: number; what: () => void }

const inOrder = (one: Waiting, other: Waiting) => one.at - other.at || one.order - other.order;
const settled = () => new Promise<void>(resolve => setImmediate(resolve));

/** It starts on the next tick, so all that sets a scene up happens at `from`. */
export function realTime(from = 0): Time {
  let start: number | null = null;
  setImmediate(() => { start ??= performance.now() - from * 1000; });
  const clock = () => (start === null ? from : (performance.now() - start) / 1000);
  let waiting: Waiting[] = [];
  let at: number | null = null, count = 0, timer: ReturnType<typeof setTimeout> | null = null;
  const now = () => at ?? Math.min(clock(), waiting[0]?.at ?? Infinity);
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = waiting.length ? setTimeout(next, Math.max(0, waiting[0]!.at - clock()) * 1000) : null;
  };
  const next = () => {
    timer = null;
    const entry = waiting.shift();
    if (entry) {
      at = entry.at;
      try { entry.what(); } finally { at = null; }
    }
    schedule();
  };
  return {
    now,
    after(seconds, what) {
      const entry = { at: now() + Math.max(0, seconds), order: count++, what };
      waiting.push(entry);
      waiting.sort(inOrder);
      schedule();
      return () => {
        waiting = waiting.filter(other => other !== entry);
        schedule();
      };
    },
    stop() {
      waiting = [];
      schedule();
    },
  };
}

export interface HeldTime extends Time {
  pass(seconds: number): void;
  /** Gives way between each, so that what it set off settles first. */
  catchUp(until: number): Promise<void>;
}

export function heldTime(): HeldTime {
  let now = 0, count = 0;
  let waiting: Waiting[] = [];
  const next = (until: number, inclusive: boolean) => waiting.filter(entry => (inclusive ? entry.at <= until : entry.at < until)).sort(inOrder)[0];
  const take = (entry: Waiting) => {
    waiting = waiting.filter(other => other !== entry);
    now = entry.at;
    entry.what();
  };
  return {
    now: () => now,
    after(seconds, what) {
      const entry: Waiting = { at: now + Math.max(0, seconds), order: count++, what };
      waiting.push(entry);
      return () => { waiting = waiting.filter(other => other !== entry); };
    },
    stop() {
      waiting = [];
    },
    pass(seconds) {
      const until = now + seconds;
      for (let entry; (entry = next(until, true));) take(entry);
      now = until;
    },
    async catchUp(until) {
      await settled();
      for (let entry; (entry = next(until, false));) {
        take(entry);
        await settled();
      }
      now = Math.max(now, until);
      await settled();
    },
  };
}

export function chance(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
