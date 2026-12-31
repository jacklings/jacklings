// How a jackling points at what it means: where, by a position, "here", "hand" or a name it
// gave; and what, in a word or two as it sees it.

import { BLOCK, CREATURE, ITEM, JACKLING, hasBody } from '@jacklings/record';
import { withArticle, type Body, type Cell, type Place, type Pointed, type Pointing, type Target } from './sdk.ts';
import type { Piece, World } from './world.ts';

const calledBy = (world: World, me: Piece, thing: Piece): string => {
  const name = world.names.of(me, thing);
  return name ? ` called "${name}"` : '';
};

export const POSITION = '{a position}';

export const WHERE = { type: 'text', about: `a position like ${POSITION}, or "here", or "hand", or a name you gave something` } as const;

/** What it reaches sideways, as whoever points is told. */
export const REACH = 'you reach where you stand and one step north, east, south or west of it';

/** How high a block it reaches is, as high as one stands on it. */
export const BLOCK_REACH = 'from {reaches - 1} below your feet to {reaches + 1} above them';

/** Whether it reaches what begins at this level, a block or what lies there. */
export const inReach = (me: Body, level: number): boolean => Math.abs(level - me.at[2]) <= me.reaches;

export function reachSaid(me: Body, block: boolean): string {
  const feet = me.at[2], top = block ? 1 : 0;
  return `standing ${feet} high, you reach from ${feet - me.reaches + top} to ${feet + me.reaches + top}`;
}

export const HEIGHT = { type: 'number', whole: true, optional: true, about: `left out: what is in front of you there, or on top. Else how high it is: a block is as high as one stands on it, a thing as high as it lies. You reach a block ${BLOCK_REACH}, a thing from {reaches} below to {reaches} above` } as const;

export const whatOf = (on: string[]) => ({ type: 'text', about: `what it is, in a word or two, as you see it: ${[...on.map(called => `"${called}"`), 'or a name you gave it'].join(', ')}` }) as const;

/** Where a jackling points: a place, its hand, or a thing it named. */
export interface Aimed {
  hand: boolean;
  cell: Cell;
  at: Place;
  piece?: Piece;
}

/** A thing pointed at, as its thing is known by. */
export interface Found extends Target { thing: Piece }

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** Its level, without what is soft under it. */
function levelOf(world: World, [x, y, z]: Place): number {
  while (world.grid.thingAt([x, y, z - 1])?.soft) z--;
  return z;
}

export function facing(world: World, me: Piece, [x, y]: Cell): Place {
  let z = me.at[2];
  if (world.open([x, y, z])) {
    const below = world.column([x, y]).findLast(([level]) => level < z);
    return [x, y, below ? below[0] + 1 : Math.min(z, 0)];
  }
  while (!world.open([x, y, z])) z++;
  return [x, y, levelOf(world, [x, y, z]) > me.at[2] + me.reaches ? me.at[2] + me.tall : z];
}

function outOfReach(world: World, me: Piece, at: Place, block = false): string | null {
  return inReach(me, levelOf(world, at)) ? null : `The stack there is ${at[2] + (block ? 1 : 0)} high. That is out of your reach: ${reachSaid(me, block)}.`;
}

function aim(world: World, me: Piece, said: string, within: NonNullable<Pointing['within']>, height?: number): Aimed | string {
  const text = said.trim();
  let target: Aimed;
  const { places } = world, position = places.meant(me.cell, text);
  const meant = (cell: Cell): Aimed => ({ hand: false, cell, at: height === undefined ? facing(world, me, cell) : [cell[0], cell[1], height] });
  if (/^(my |the )?hand$/i.test(text)) return { hand: true, cell: me.cell, at: me.at };
  if (/^here$/i.test(text)) target = meant(me.cell);
  else if (position) target = meant(position);
  else {
    const named = world.names.meant(me, text);
    if (!named) return `You know nothing by the name "${text}". Say where by a position like ${places.example}, by "here", by "hand", or by a name you know.`;
    if ('place' in named) target = meant(named.place);
    else {
      const { piece } = named;
      if (me.hand === piece) return { hand: true, cell: me.cell, at: me.at };
      if (!piece.at) return `You do not know where "${text}" is now.`;
      const cell: Cell = [piece.at[0], piece.at[1]];
      target = { hand: false, cell, at: piece.what === BLOCK ? [cell[0], cell[1], piece.at[2] + 1] : piece.at, piece };
    }
  }
  if (within === 'anywhere') return target;
  const dx = Math.abs(target.cell[0] - me.cell[0]), dy = Math.abs(target.cell[1] - me.cell[1]);
  if (within === 'reach' ? dx + dy > 1 : !world.sees(me, target.cell))
    return within === 'sight' ? 'That is out of your sight.' : `${world.said(me, target.cell)} is out of your reach: ${REACH}. ${world.where(me)}`;
  return target;
}

function bare(world: World, me: Piece, [x, y, z]: Place): boolean {
  const beside = Math.abs(x - me.at[0]) + Math.abs(y - me.at[1]) === 1 && z >= me.at[2] && z < me.at[2] + me.tall;
  return beside || (world.open([x, y, z + 1]) && !world.items([x, y, z + 1]).length);
}

/** What there is where it points, that a verb could be done to. */
function there(world: World, me: Piece, target: Aimed): Found[] | string {
  const { cell, at } = target, found: Found[] = [];
  const of = (piece: Piece, inHand = false) => {
    if (piece.what === BLOCK && piece.def.liquid) return;
    found.push({ called: hasBody(piece) ? world.who(me, piece, true) : world.called(piece), thing: piece, at, cell, inHand });
  };
  const standing = world.bodyAt(at), lying = world.items(at).at(-1), below: Place = [at[0], at[1], at[2] - 1], under = world.surface(below);
  if (target.hand) {
    if (!me.hand) return 'Your hand is empty.';
    of(me.hand, true);
  } else if (target.piece) {
    const { piece } = target;
    if (piece.what === ITEM ? lying !== piece : piece.what === BLOCK && !bare(world, me, piece.at)) return 'Something lies on top of it.';
    of(piece);
  } else {
    if (standing && standing !== me) of(standing);
    if (lying) of(lying);
    if (under && (bare(world, me, below) || standing === me)) of(under);
  }
  return found;
}

const FILLERS = new Set(['a', 'an', 'the', 'my', 'this', 'that', 'some', 'of']);
const PEOPLE = ['someone', 'somebody', 'person', 'agent', 'jackling', 'stranger', 'other', 'else', 'one'];

export const words = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(word => word && !FILLERS.has(word)).map(word => word.replace(/(?<=..[^s])s$/, ''));

function fitting(world: World, me: Piece, found: Found): Set<string> {
  const said = [found.called], { thing } = found;
  if (thing.what === CREATURE) said.push('creature animal');
  if (thing.what === JACKLING) said.push(PEOPLE.join(' '));
  if (thing.what === BLOCK) said.push('block');
  if (thing.def.also) said.push(thing.def.also);
  const name = world.names.of(me, thing);
  if (name) said.push(name);
  return new Set(words(said.join(' ')));
}

const fits = (world: World, me: Piece, found: Found, said: string): boolean => {
  const told = words(said), fit = fitting(world, me, found);
  return told.length > 0 && told.every(word => fit.has(word));
};

const spoken = (world: World, me: Piece, found: Found) => (hasBody(found.thing) ? found.called : `${withArticle(found.called)}${calledBy(world, me, found.thing)}`);

function elsewhere(world: World, me: Piece, said: string, not: Cell): string {
  const seen: [number, string][] = [];
  for (const cell of world.disc(me.sees, me.cell)) {
    if (same(cell, not)) continue;
    const things = there(world, me, { hand: false, cell, at: facing(world, me, cell) });
    const found = typeof things === 'string' ? undefined : things.find(one => one.thing !== me && fits(world, me, one, said));
    if (found) seen.push([Math.hypot(cell[0] - me.cell[0], cell[1] - me.cell[1]), `${spoken(world, me, found)} at ${world.said(me, cell)}`]);
  }
  if (me.hand && !same(not, me.cell)) {
    const held = there(world, me, { hand: true, cell: me.cell, at: me.at }) as Found[];
    if (fits(world, me, held[0]!, said)) seen.unshift([0, `${spoken(world, me, held[0]!)} in your hand`]);
  }
  return seen.length ? ` You see ${seen.sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, where]) => where).join(', and ')}.` : '';
}

function meant(world: World, me: Piece, target: Aimed, things: Found[], said: string): Found[] | string {
  if (!words(said).length) return 'Say what it is that you mean.';
  const fit = things.filter(one => fits(world, me, one, said));
  if (fit.length) return fit;
  const where = target.hand ? 'In your hand' : `At ${world.said(me, target.cell)}`;
  const is = things.filter(one => one.thing !== me).map(one => spoken(world, me, one));
  const top = world.surface([...target.cell, world.height(target.cell) - 1]);
  const none = is.length ? `there is no "${said.trim()}", only ${is.length === 1 ? is[0] : `${is.slice(0, -1).join(', ')} and ${is.at(-1)}`}`
    : top ? `there is nothing but ${world.called(top)}` : `there is no "${said.trim()}"`;
  return `${where} ${none}.${elsewhere(world, me, said, target.cell)}`;
}

/** Where it points and what it may mean there; within its reach, only what it reaches. */
export function pointed(world: World, me: Piece, where: string, { what, within = 'reach', height }: Pointing = {}): Pointed | string {
  const target = aim(world, me, where, within, height);
  if (typeof target === 'string') return target;
  const found = there(world, me, target);
  if (typeof found === 'string') return found;
  const things = what === undefined ? found : meant(world, me, target, found, what);
  if (typeof things === 'string') return things;
  const { cell, at, hand } = target;
  if (within !== 'reach' || hand) return { cell, at, hand, things };
  const reached = things.filter(one => one.inHand || !outOfReach(world, me, one.thing.at ?? one.at, one.thing.what === BLOCK));
  const out = what === undefined ? outOfReach(world, me, at) : !reached.length && outOfReach(world, me, things[0]!.thing.at ?? at, things[0]!.thing.what === BLOCK);
  return out || { cell, at, hand, things: reached };
}
