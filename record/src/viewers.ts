// What viewers may see: all that is not secret, and all of it from the first phase that reveals on.

import { phaseNamed, phaseOf } from './lines.ts';
import type { Line, Phase, ThingState } from './record.ts';
import { take, type Things } from './things.ts';

export interface Viewing {
  /** As viewers see them now. A new map once all is revealed. */
  readonly things: ReadonlyMap<string, ThingState>;
  readonly revealed: boolean;
  take(line: Line): void;
  /** Whether viewers may see this line now. */
  sees(line: Line): boolean;
}

export function viewing(): Viewing {
  const all: Things = new Map();
  let seen: Things = new Map(), revealed = false, phases: Phase[] = [];
  const sees = (line: Line) => revealed || !('secret' in line && line.secret);
  return {
    get things() { return seen; },
    get revealed() { return revealed; },
    sees,
    take(line) {
      take(all, line);
      if (line.type === 'start') phases = line.phases;
      const begun = phaseOf(line);
      if (!revealed && begun !== undefined && phaseNamed(phases, begun)?.reveals) {
        revealed = true;
        seen = new Map(all);
      } else if (revealed) seen = all;
      else if (sees(line)) take(seen, line);
    },
  };
}

export function viewedAfter(lines: readonly Line[], last = lines.length - 1): Viewing {
  const viewers = viewing();
  for (let number = 0; number <= last && number < lines.length; number++) viewers.take(lines[number]!);
  return viewers;
}
