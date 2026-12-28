// The pace a record plays at: at 1× and live no faster than what is said can be read; a running
// scene is followed a little behind; a throw the camera goes with is slowed.

const AHEAD = 8, BACKLOG = 4, SLOWEST = 0.6;
const CATCH_UP = 2, BEHIND_MOST = 30;
const PACE_EASE = 0.6;
const RAMPED = 0.35;

export interface Pacing {
  goal: number; whole: number;
  live: boolean;
  speed: number;
  reading(after: number, until: number): number;
  flown(): number | undefined;
}

export class Pace {
  private pace = 1;
  private owed = 0;
  private countedTo = 0;

  at(passed: number, { goal, whole, live, speed, reading, flown }: Pacing): { pace: number; behind: number } {
    const behind = whole - goal;
    let want = live ? (behind > 1 ? CATCH_UP : 1) : speed;
    this.owed = goal < this.countedTo || goal - this.countedTo > AHEAD ? 0 : this.owed + reading(this.countedTo, goal);
    this.owed = Math.max(0, this.owed - passed);
    this.countedTo = goal;
    if (live || speed === 1) {
      const coming = reading(goal, goal + AHEAD);
      if (coming > 0) want = Math.min(want, Math.max(SLOWEST, AHEAD / coming));
      if (this.owed > BACKLOG) want = Math.min(want, Math.max(SLOWEST, BACKLOG / this.owed));
      if (live && behind >= BEHIND_MOST) want = Math.max(want, 1);
    }
    this.pace = want + (this.pace - want) * Math.exp(-passed / PACE_EASE);
    const thrown = (live ? behind < BEHIND_MOST : speed === 1) ? flown() : undefined;
    return { pace: this.pace * (thrown === undefined ? 1 : 1 - (1 - RAMPED) * Math.sin(Math.PI * thrown)), behind };
  }
}
