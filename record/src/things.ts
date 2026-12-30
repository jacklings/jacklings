// The things on a stage at a moment: taken from the record line after line, or folded from all of it.
// Here are also the few properties the record itself reads: of the stage thing, and of a jackling.

import { BLOCK, STAGE, type Id, type Line, type Now, type Position, type Ref, type ThingState } from './record.ts';
import { blocksOf } from './sections.ts';

export const JACKLING = 'jackling', HOST = 'host', ITEM = 'item', GROWTH = 'growth', CREATURE = 'creature', MARK = 'mark';

/** Every what of a thing. `kinds`: it is of one of many kinds, each with its own look; else one look is for all of it. `body`: it lives, and may die.
 *  `mind`: an AI of the scene, whose number is its `id` and the `who` of its lines. A host is told and acts, as a jackling is and does, but takes no part in what goes on:
 *  it comes in with its `name` and the `setting` it came from, and has a body only while it has a place. */
export const WHATS = {
  [BLOCK]: { kinds: true, body: false, mind: false },
  [ITEM]: { kinds: true, body: false, mind: false },
  [GROWTH]: { kinds: true, body: false, mind: false },
  [CREATURE]: { kinds: true, body: true, mind: false },
  [JACKLING]: { kinds: false, body: true, mind: true },
  [HOST]: { kinds: false, body: 'placed', mind: true },
  [MARK]: { kinds: false, body: false, mind: false },
  [STAGE.what]: { kinds: false, body: false, mind: false },
} as const satisfies Record<string, { kinds: boolean; body: boolean | 'placed'; mind: boolean }>;
export type What = keyof typeof WHATS;
/** The whats of many kinds. */
export type Kinded = { [W in What]: typeof WHATS[W]['kinds'] extends true ? W : never }[What];

const whatOf = (what: string) => (Object.hasOwn(WHATS, what) ? WHATS[what as What] : undefined);
export const hasKinds = (what: string): what is Kinded => !!whatOf(what)?.kinds;
export const hasBody = ({ what, at }: { what: string; at?: unknown }): boolean => {
  const body = whatOf(what)?.body;
  return body === 'placed' ? !!at : !!body;
};
export const isMind = (what: string): boolean => !!whatOf(what)?.mind;

export const jackling = (id: number): Ref => ({ what: JACKLING, id });

export interface StageState {
  /** The kind of the phase that goes on now. */
  phase?: string;
  /** Seconds its time had left: it goes on, after its own line. Without, it begins. */
  left?: number;
  /** Why the phase before it ended. */
  why?: string;
  /** How the scene came out: its last line. */
  ended?: string;
}

/** How a scene ended: its time was up, a person ended it, nobody was left, its stage's rules said so, it broke, the recorder quit, or an AI of it could not play. */
export const ENDED_BY = ['time', 'hand', 'empty', 'stage', 'broke', 'quit', 'unplayable'] as const;
export type EndedBy = typeof ENDED_BY[number];
/** Of these, why whoever runs the scene ends a phase, not the stage's rules. */
export type Ending = Extract<EndedBy, 'time' | 'hand' | 'empty'>;
/** It was cut off: nothing is made of it unasked. */
export const isCutOff = (by: EndedBy | undefined): boolean => by === 'hand' || by === 'unplayable';
export const isEndedBy = (how: unknown): how is EndedBy => (ENDED_BY as readonly unknown[]).includes(how);

/** Whether a jackling is alive. More only when a stage needs them. */
export const STATUSES = ['alive', 'dead'] as const;
export type Status = typeof STATUSES[number];

export interface JacklingState {
  /** It enters with one, and keeps one. */
  status?: Status;
  /** Why its status is what it is, or why it went. */
  why?: string;
  /** What it calls itself. */
  name?: string;
  /** What it calls other things and places: by a thing's key (keyOf), which follows a block through its moves, or by a place (placeKey). */
  names?: Record<string, string>;
}

export type Things = Map<string, ThingState>;

export const isDead = (thing: object | undefined): boolean => !!thing && 'status' in thing && thing.status === 'dead';

/** A thing is known by its id, or, as a block in the grid, by its position. What a thing is, is one word; the ids 1 and '1' are the same. */
export const keyOf = (ref: Pick<ThingState, 'what' | 'id' | 'at'>): string => (ref.id !== undefined ? `${ref.what} ${ref.id}` : `${ref.what} ${ref.at!.join(',')}`);

/** How lines name a thing now. */
export const refOf = (thing: ThingState): Ref => (thing.id !== undefined ? { what: thing.what, id: thing.id } : { what: BLOCK, at: thing.at! });

/** A place, or a cell of the grid, as one text: the key of a map, and how lines name a place. */
export const placeKey = ([x, y, z]: Readonly<Position>): string => `at ${x} ${y} ${z}`;
export const cellKey = ([x, y]: readonly [x: number, y: number]): string => `at ${x} ${y}`;
/** The place, or the cell, a key is of. */
export const placeOf = (key: string): Position => key.slice(3).split(' ').map(Number) as Position;
export const cellOf = (key: string): [x: number, y: number] => key.slice(3).split(' ').map(Number) as [number, number];

export const thingOf = (things: ReadonlyMap<string, ThingState>, ref: Pick<ThingState, 'what' | 'id' | 'at'>): ThingState | undefined => things.get(keyOf(ref));

function changed(thing: ThingState, now: Now): ThingState {
  const next: ThingState = { ...thing };
  for (const [property, value] of Object.entries(now)) {
    if (value === null) delete next[property];
    else next[property] = value;
  }
  // A block back in the grid is known by its position again.
  if (next.what === BLOCK && next.at) delete next.id;
  return next;
}

/** A thing known by another key now: the names jacklings gave it go along. */
function moved(things: Things, from: string, to: string): void {
  for (const [key, thing] of things) {
    const names = thing.names as Record<string, string> | undefined;
    if (thing.what !== JACKLING || !names || !Object.hasOwn(names, from)) continue;
    const { [from]: name, ...rest } = names;
    things.set(key, { ...thing, names: { ...rest, [to]: name! } });
  }
}

/** The stage thing is there from the start; the start may say its first state. A changed thing is a new object. */
export function take(things: Things, line: Line): void {
  if (line.type === 'start') {
    things.clear();
    for (const thing of [{ ...STAGE }, ...blocksOf(line.blocks), ...line.things]) things.set(keyOf(thing), thing);
  } else if (line.type === 'enter') {
    things.set(keyOf(line.thing), line.thing);
  } else if (line.type === 'exit') {
    things.delete(keyOf(line.thing));
  } else if (line.type === 'change') {
    // One that is not there entered in secret: see viewers.ts.
    const was = thingOf(things, line.thing);
    if (!was) return;
    const now = changed(was, line.now), from = keyOf(was), to = keyOf(now);
    if (from !== to) {
      things.delete(from);
      moved(things, from, to);
    }
    things.set(to, now);
  }
}

export function thingsAfter(lines: readonly Line[], last = lines.length - 1): Things {
  const things: Things = new Map();
  for (let number = 0; number <= last && number < lines.length; number++) take(things, lines[number]!);
  return things;
}

export const heldBy = (things: ReadonlyMap<string, ThingState>, holder: Id): ThingState[] => [...things.values()].filter(thing => thing.heldBy === holder);

/** All that are of one kind of thing, by the stage's word for it: every `ballot`, every `block`. */
export const thingsOf = (things: ReadonlyMap<string, ThingState>, what: string): ThingState[] => [...things.values()].filter(thing => thing.what === what);
