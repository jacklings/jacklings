// The timers of a world: what the rules set to happen later, each stopped when its owner is gone, and
// those of a run of a phase: they run while it runs, wait while it waits, and are gone when it ends.
// What a timer does is one moment of the world.

import type { Timers } from './sdk.ts';
import type { PhaseRun, Piece, World } from './world.ts';

/** `left`: the seconds until it is due, as of when it last waited; `due`: when it is due, while its run runs. */
export interface PhaseTimer { seconds: number; what: () => void; repeat: boolean; left: number; due?: number; cancel?: () => void }

export class Timing {
  private readonly world: World;

  constructor(world: World) {
    this.world = world;
  }

  /** All a timer does comes to rest and is seen, as what an act does. The function it gives calls it off. */
  private later(seconds: number, what: () => void): () => void {
    const { world } = this, answered = world.acting?.hosted?.id ?? world.answered;
    return world.host.after(seconds, () => world.answering(answered, () => world.moment(() => {
      what();
      world.settled(null);
    })));
  }

  /** It stops when its owner is gone. `first`: when it is first due, if not after `seconds`. */
  timer(owner: Piece, seconds: number, what: () => void, repeat: boolean, first = seconds): () => void {
    let cancel = (): void => {};
    const run = (after: number) => {
      cancel = this.later(after, () => {
        owner.cancels.delete(cancel);
        if (owner.gone) return;
        if (repeat) run(seconds);
        what();
      });
      owner.cancels.add(cancel);
    };
    run(first);
    return () => {
      cancel();
      owner.cancels.delete(cancel);
    };
  }

  /** Of the run: they start at once if it runs, else when it goes on. */
  phase(run: PhaseRun, running: boolean): Timers {
    const add = (seconds: number, what: () => void, repeat: boolean) => {
      const timer: PhaseTimer = { seconds, what, repeat, left: seconds };
      run.timers.push(timer);
      if (running) this.start(run, timer);
    };
    return { after: (seconds, what) => add(seconds, what, false), every: (seconds, what) => add(seconds, what, true) };
  }

  /** The run waits: its timers keep the time they have left. */
  pause(run: PhaseRun): void {
    const now = this.world.host.now();
    for (const timer of run.timers) {
      if (!timer.cancel) continue;
      timer.cancel();
      delete timer.cancel;
      timer.left = Math.max(0, timer.due! - now);
    }
  }

  /** The run runs: its timers go on with the time they have left. */
  resume(run: PhaseRun): void {
    for (const timer of run.timers) this.start(run, timer);
  }

  private start(run: PhaseRun, timer: PhaseTimer): void {
    timer.due = this.world.host.now() + timer.left;
    timer.cancel = this.timer(this.world.stagePiece, timer.seconds, () => {
      if (timer.repeat) timer.due = this.world.host.now() + timer.seconds;
      else run.timers.splice(run.timers.indexOf(timer), 1);
      timer.what();
    }, timer.repeat, timer.left);
  }
}
