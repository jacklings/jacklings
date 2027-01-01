// What of the things on a stage is drawn, and as what: each by its look (`lookOf`) with the states
// that hold, the facts its look names read with care, for a scene may be made by hand. A block fills
// its cell, and a growth stands in one; a creature, a jackling and what its look draws as a jackling's figure stand and walk; anything
// else lies where it is or is held. A thing without a look is not drawn.

import { clockSaid, holds, isColour, lookOf, type BlockLook, type Icon, type Look, type Looks, type When } from '@jacklings/looks';
import { BLOCK, GROWTH, JACKLING, SIDES, STAGE, hasBody, isDead, isMind, keyOf, thingOf, type Id, type Position, type ThingState } from '@jacklings/record';
import type { Member } from '@jacklings/scene';
import type { Going } from './playback.ts';
import { turnedSide } from './stage/space.ts';

/** How a thing looks now: its kind's colour, shape, opacity and whether it lies, over them those of the states that hold. */
export interface Worn { colour?: string; shape?: string; opacity?: number; lying?: boolean }

export interface Bar { icon: Icon; level: number; text: string }

/** The facts its look draws. `ring`: as wide as the fact. `sits`: this many levels above its place. `clock`: the phase whose time left it shows. */
export interface Drawn { bars: Bar[]; writing?: string; ring?: number; sits?: number; clock?: Look['clock'] }

interface Placed { thing: ThingState; key: string; at: Position; turn: number; tilt: number; worn: Worn; drawn: Drawn }

/** A block or a growth, in its cell. `wears`: the same for all that are drawn alike. `nests`: of a growth, its cell and those beside it where something lies in growth, if any. */
export interface Standing extends Placed { look: BlockLook; wears: string; nests?: Position[] }
export interface Lying extends Placed {}
/** Drawn as a figure: a creature, or `figure`, the number of the jackling whose figure it is drawn as. `route`: the way it goes now, `since` a second until it `arrives`. */
export interface Body extends Placed { dead: boolean; figure?: number; route?: Position[]; since?: number; arrives?: number; holds?: Held }
export interface Present extends Body {
  id: number;
  /** What it calls itself, and what it calls things and places, by their keys. */
  name?: string; names: Record<string, string>;
}
export interface Sign { at: Position; text: string }
export interface Held { key: string; worn: Worn; writing?: string }
/** On its way through the air or over the ground. `whole`: a block that stands before and after. `route`: where its middle is, in space. */
export interface Moved { key: string; worn: Worn; whole: boolean; route: Position[]; since: number; until: number; of?: number }

/** `jacklings`: the minds on the stage, a host with a place too. `figures`: the others drawn as figures. */
export interface Staged { blocks: Standing[]; growths: Standing[]; items: Lying[]; figures: Body[]; jacklings: Present[]; signs: Sign[]; moved: Moved[] }

export const MOST_SEEN = 40;

const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
export const isPosition = (value: unknown): value is Position => Array.isArray(value) && value.length === 3 && value.every(number);
const isId = (value: unknown): value is Id => typeof value === 'string' || number(value);
const angle = (value: unknown): number => (number(value) ? value : 0);

const namesOf = (value: unknown): Record<string, string> =>
  Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).filter((named): named is [string, string] => typeof named[1] === 'string'));

export const middleOfCell = ([x, y, z]: Position): Position => [x + 0.5, y + 0.5, z + 0.5];
const onTheGround = ([x, y, z]: Position): Position => [x + 0.5, y + 0.5, z];
const inAHand = ([x, y, z]: Position): Position => [x + 0.5, y + 0.5, z + 1];

const stands = ({ what }: ThingState): boolean => what === BLOCK || what === GROWTH;
const isShaped = (worn: Worn): boolean => worn.shape !== undefined || worn.colour !== undefined;

/** The kind of the block or the growth, as `what` says, at a place, if one stands there. */
export type KindAt = (at: Position, what: string) => string | undefined;

/** Whether a When holds on a thing: on its facts, or, for a block or a growth, its neighbours of the same what, on the side of its shape as it is turned. One on joints is the shape's to know. */
export function holdsOn(when: When, thing: ThingState, kindAt: KindAt): boolean {
  if (!('beside' in when)) return holds(when, thing);
  if (!isPosition(thing.at)) return false;
  const [x, y, z] = thing.at, [dx, dy] = turnedSide(SIDES[when.beside], angle(thing.turn));
  return thing.kind !== undefined && kindAt([x + dx, y + dy, z], thing.what) === thing.kind;
}

function wornOf(look: Look, thing: ThingState, kindAt: KindAt): Worn {
  const worn: Worn = {
    ...look.colour !== undefined && { colour: look.colour }, ...look.shape !== undefined && { shape: look.shape },
    ...look.opacity !== undefined && { opacity: look.opacity }, ...look.lying !== undefined && { lying: look.lying },
  };
  for (const { when, ...state } of look.states ?? []) if (holdsOn(when, thing, kindAt)) Object.assign(worn, state);
  return worn;
}

function drawnOf(look: Look, thing: ThingState): Drawn {
  const bars = (look.bars ?? []).flatMap(({ fact, most, icon }) => {
    const value = thing[fact];
    return number(value) ? [{ icon, level: Math.min(1, Math.max(0, value / most)), text: `${fact}: ${Math.round(value * 100) / 100} of ${most}` }] : [];
  });
  const factOf = (name: string | undefined): unknown => (name === undefined ? undefined : thing[name]);
  const writing = factOf(look.writing), ring = factOf(look.ring), sits = factOf(look.sits);
  return {
    bars,
    ...typeof writing === 'string' && { writing },
    ...number(ring) && ring > 0 && { ring: Math.min(MOST_SEEN, Math.round(ring)) },
    ...number(sits) && { sits },
    ...look.clock && { clock: look.clock },
  };
}

/** Where the middle of a thing is, in space; of one that is held, where its holder has it. */
function whereIs(thing: ThingState, things: ReadonlyMap<string, ThingState>): Position | undefined {
  if (isPosition(thing.at)) return thing.what === BLOCK ? middleOfCell(thing.at) : onTheGround(thing.at);
  const holder = isId(thing.heldBy) ? thingOf(things, { what: JACKLING, id: thing.heldBy }) : undefined;
  return holder && isPosition(holder.at) ? inAHand(holder.at) : undefined;
}

/** A point of a route, as far along it as `part` (0 to 1). */
export function along(route: readonly Position[], part: number): Position {
  const exact = Math.min(1, Math.max(0, part)) * (route.length - 1), from = Math.floor(exact), a = route[from]!, b = route[Math.min(from + 1, route.length - 1)]!;
  return [0, 1, 2].map(axis => a[axis]! + (b[axis]! - a[axis]!) * (exact - from)) as Position;
}

/** How far what goes on from `since` until `until` has come by then (0 to 1). */
export const partOf = (since: number, until: number, seconds: number): number =>
  (until > since ? Math.min(1, Math.max(0, (seconds - since) / (until - since))) : 1);

const cellOf = (at: Position): Position => at.map(Math.floor) as Position;

/** Growth as it stands around what lies in it: `lies` are the places of all that does. Growth with nothing in or beside it is the same entry. */
function nesting(): (growths: Standing[], lies: readonly Position[]) => Standing[] {
  const made = new WeakMap<Standing, Standing>();
  return (growths, lies) => {
    const grown = new Set(growths.map(({ at }) => String(at))), nests = new Map(lies.map(cellOf).filter(at => grown.has(String(at))).map(at => [String(at), at]));
    if (!nests.size) return growths;
    return growths.map(growth => {
      const [x, y, z] = growth.at, around = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => nests.get(String([x + dx, y + dy, z]))).filter(nest => nest !== undefined));
      if (!around.length) return growth;
      const was = made.get(growth);
      if (was && String(was.nests) === String(around)) return was;
      const entry: Standing = { ...growth, nests: around };
      made.set(growth, entry);
      return entry;
    });
  };
}

/** Sorts the things of a moment into what is drawn, `members` its minds as they are by then: a host joins a running scene later. What did not change since the time before is the same list, with the same entries. */
export function staging(looks: Looks, members: () => readonly Member[]): (things: ReadonlyMap<string, ThingState>, going?: readonly Going[]) => Staged {
  const made = new WeakMap<ThingState, Standing | Lying | Sign>(), nested = nesting();
  let before: Staged = { blocks: [], growths: [], items: [], figures: [], jacklings: [], signs: [], moved: [] };
  /** The jackling a thing is drawn as: a mind as itself, else the one its look's `figure` names. */
  const figureOf = (look: Look, thing: ThingState): number | undefined => {
    const number = isMind(thing.what) ? thing.id : look.figure === undefined ? undefined : thing[look.figure];
    return members().find(member => member.number === number)?.number;
  };
  const kept = <Entry>(was: Entry[], now: Entry[]): Entry[] => (was.length === now.length && now.every((entry, at) => entry === was[at]) ? was : now);

  function placed(thing: ThingState, look: Look, at: Position, kindAt: KindAt): Placed {
    return { thing, key: keyOf(thing), at, turn: angle(thing.turn), tilt: angle(thing.tilt), worn: wornOf(look, thing, kindAt), drawn: drawnOf(look, thing) };
  }

  /** The same entry as before while the thing and how it looks are the same. */
  function entryOf(thing: ThingState, look: Look, at: Position, kindAt: KindAt): Standing | Lying | Sign | null {
    const one = placed(thing, look, at, kindAt), was = made.get(thing);
    if (stands(thing)) {
      const block = look as BlockLook, wears = JSON.stringify([one.worn, block.surface]);
      if (was && 'wears' in was && was.wears === wears) return was;
      const entry: Standing = { ...one, look: block, wears };
      made.set(thing, entry);
      return entry;
    }
    const key = JSON.stringify([one.worn, one.drawn.writing]);
    if (was && JSON.stringify('worn' in was ? [was.worn, was.drawn.writing] : [{}, was.text]) === key) return was;
    const entry = isShaped(one.worn) ? one : one.drawn.writing !== undefined ? { at, text: one.drawn.writing } : null;
    if (entry) made.set(thing, entry);
    return entry;
  }

  return (things, going = []) => {
    const blocks: Standing[] = [], growths: Standing[] = [], items: Lying[] = [], signs: Sign[] = [], figures: Body[] = [], jacklings: Present[] = [], moved: Moved[] = [];
    const onTheWay = new Map<string, Going>(), hands = new Map<string, Held>(), cells = new Map<string, string>();
    for (const one of going) if (one.key !== undefined) onTheWay.set(one.key, one);
    for (const thing of things.values()) if (stands(thing) && isPosition(thing.at) && thing.kind !== undefined) cells.set(`${thing.what} ${thing.at}`, thing.kind);
    const kindAt: KindAt = (at, what) => cells.get(`${what} ${at}`);
    const routeOf = (moving: Going | undefined): Position[] | undefined => {
      const path = moving?.line.type === 'change' ? moving.line.path?.filter(isPosition) : undefined;
      return path && path.length > 1 ? path : undefined;
    };
    for (const thing of things.values()) {
      const look = lookOf(looks, thing);
      if (!look) continue;
      const moving = onTheWay.get(keyOf(thing)), figure = figureOf(look, thing);
      if (hasBody(thing) || figure !== undefined) {
        if (!isPosition(thing.at)) continue;
        const route = routeOf(moving), body: Body = { ...placed(thing, look, thing.at, kindAt), dead: isDead(thing), ...figure !== undefined && { figure }, ...moving && { since: moving.line.t, arrives: moving.until }, ...route && { route } };
        if (!isMind(thing.what)) figures.push(body);
        else if (number(thing.id)) {
          jacklings.push({ ...body, id: thing.id, ...typeof thing.name === 'string' && { name: thing.name }, names: namesOf(thing.names) });
        }
        continue;
      }
      const worn = wornOf(look, thing, kindAt);
      if (moving?.was && isShaped(worn)) {
        const from = whereIs(moving.was, things), to = whereIs(thing, things);
        const route = routeOf(moving) ?? (from && to && String(from) !== String(to) ? [from, to] : undefined);
        if (route) {
          const whole = thing.what === BLOCK && isPosition(moving.was.at) && isPosition(thing.at);
          moved.push({ key: keyOf(thing), worn, whole, route, since: moving.line.t, until: moving.until, ...moving.line.of !== undefined && { of: moving.line.of } });
          continue;
        }
      }
      if (!isPosition(thing.at)) {
        if (isShaped(worn) && isId(thing.heldBy) && !hands.has(String(thing.heldBy))) {
          const writing = drawnOf(look, thing).writing;
          hands.set(String(thing.heldBy), { key: keyOf(thing), worn, ...writing !== undefined && { writing } });
        }
        continue;
      }
      const entry = entryOf(thing, look, thing.at, kindAt);
      if (!entry) continue;
      if ('wears' in entry) (thing.what === BLOCK ? blocks : growths).push(entry);
      else if ('text' in entry) signs.push(entry);
      else items.push(entry);
    }
    for (const body of jacklings) {
      const holds = hands.get(String(body.id));
      if (holds) body.holds = holds;
    }
    const lies = [...blocks, ...items, ...[...figures, ...jacklings].filter(body => body.dead)].map(({ at }) => at);
    return before = { blocks: kept(before.blocks, blocks), growths: kept(before.growths, nested(growths, lies)), items: kept(before.items, items), figures, signs: kept(before.signs, signs), jacklings, moved };
  };
}

/** The stage's light (0 night, 1 full day), the level of its sea, its sky, and the effect that is its weather, from the facts its look names; on the way there while a change of them takes its time. */
export interface Weather { light: number; sea: number; sky?: string; effect?: string }

export function weatherAt(looks: Looks, things: ReadonlyMap<string, ThingState>, going: readonly Going[], seconds: number): Weather {
  const stage = thingOf(things, STAGE), look = looks.stage;
  if (!stage) return { light: 1, sea: 0 };
  const read = (fact: string | undefined, usual: number): number => {
    if (fact === undefined) return usual;
    const now = number(stage[fact]) ? stage[fact] : usual;
    const changing = going.findLast(one => one.was && one.line.thing.what === STAGE.what && one.line.type === 'change' && Object.hasOwn(one.line.now, fact));
    const was = changing?.was && number(changing.was[fact]) ? changing.was[fact] : usual;
    return changing ? was + (now - was) * partOf(changing.line.t, changing.until, seconds) : now;
  };
  const sky = look.sky === undefined ? undefined : stage[look.sky], effect = look.weather === undefined ? undefined : stage[look.weather];
  return { light: Math.min(1, Math.max(0, read(look.light, 1))), sea: read(look.sea, 0), ...isColour(sky) && { sky }, ...typeof effect === 'string' && { effect } };
}
