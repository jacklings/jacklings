// The jacklings of a record: when each entered, died and left, by the lines that say so.

import { inChat } from './lines.ts';
import type { Line } from './record.ts';
import { JACKLING, isDead, type JacklingState } from './things.ts';

/** Its mind rests at that line: the last it did was to write, and it was told nothing since. */
export function restsAt(lines: readonly Line[], number: number, who: number): boolean {
  for (let at = Math.min(number, lines.length - 1); at >= 0; at--) {
    const line = lines[at]!;
    if (inChat(line) && line.who === who) return line.type === 'write';
  }
  return false;
}

export interface Presence {
  id: number;
  /** The line it first entered with. */
  entered: number;
  died?: number;
  /** The line it left with, while it is not back. */
  left?: number;
}

/** In the order they first entered. */
export function jacklingsOf(lines: readonly Line[]): Presence[] {
  const found = new Map<number, Presence>();
  const enters = (id: unknown, state: JacklingState, number: number) => {
    if (typeof id !== 'number') return;
    const known = found.get(id) ?? { id, entered: number };
    delete known.left;
    if (isDead(state)) known.died ??= number;
    found.set(id, known);
  };
  lines.forEach((line, number) => {
    if (line.type === 'start') {
      for (const thing of line.things) if (thing.what === JACKLING) enters(thing.id, thing as JacklingState, number);
      return;
    }
    if ((line.type !== 'enter' && line.type !== 'change' && line.type !== 'exit') || line.thing.what !== JACKLING) return;
    const known = found.get(line.thing.id as number);
    if (line.type === 'enter') enters(line.thing.id, line.thing as JacklingState, number);
    else if (!known) return;
    else if (line.type === 'exit') known.left = number;
    else {
      if (isDead(line.now)) known.died ??= number;
    }
  });
  return [...found.values()];
}
