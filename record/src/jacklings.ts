// The jacklings of a record, and all its figures: when each entered, died and left, by the lines that say so.

import { inChat } from './lines.ts';
import type { Line, ThingState } from './record.ts';
import { JACKLING, hasBody, isDead, isMind, type JacklingState } from './things.ts';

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
export const jacklingsOf = (lines: readonly Line[]): Presence[] => presences(lines, thing => thing.what === JACKLING);

/** The minds seen on the stage, in the order they first entered: the jacklings, and each host with a place. */
export const figuresOf = (lines: readonly Line[]): Presence[] => presences(lines, thing => isMind(thing.what) && hasBody(thing));

function presences(lines: readonly Line[], counts: (thing: ThingState) => boolean): Presence[] {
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
      for (const thing of line.things) if (counts(thing)) enters(thing.id, thing as JacklingState, number);
      return;
    }
    if (line.type === 'enter' && counts(line.thing)) return enters(line.thing.id, line.thing as JacklingState, number);
    if ((line.type !== 'change' && line.type !== 'exit') || !isMind(line.thing.what)) return;
    const known = found.get(line.thing.id as number);
    if (!known) return;
    else if (line.type === 'exit') known.left = number;
    else {
      if (isDead(line.now)) known.died ??= number;
    }
  });
  return [...found.values()];
}
