// What a block stage is made of, as its author writes it: things, their rules and events, verbs, and
// the running stage the rules get. +y is north, +x is east; a block at level z fills z to z + 1.
// The ground is blocks like any other, usually at level -1, so that what stands on it is at 0.

import type { Abilities, Ability, Able } from './abilities.ts';
import type { ActAnswer, Args, Given } from '@jacklings/host';
import type { ActLook, BlockLook, Look, State } from '@jacklings/looks';
import { JACKLING, SIDES, hasBody, type Id, type Position, type Structure } from '@jacklings/record';
import type { Made, ShapeTrait } from './trait.ts';

export type Cell = readonly [x: number, y: number];
export type Place = readonly [x: number, y: number, z: number];
export type Spot = Cell | Place;
export type Facts = Record<string, unknown>;


/** Timers: what runs `after` some seconds, or `every` so many. Those of a thing are its own and stop when it is gone; those of the stage run on. */
export interface Timers {
  after(seconds: number, what: () => void): void;
  every(seconds: number, what: () => void): void;
}

/** A thing on the stage. Its facts are read on it (`mira.strength`) and written through it (`mira.set({ strength: 9 })`). */
export interface Handle extends Timers {
  readonly what: string;
  readonly kind: string;
  /** Where it is; null while somebody holds it. */
  readonly at: Place | null;
  /** Compass degrees: 0 north, 90 east. */
  readonly turn: number;
  /** Removed, replaced, eaten, or dead and gone. */
  readonly gone: boolean;
  /** `null` takes a fact away. */
  set(facts: Settable): void;
  readonly [fact: string]: any;
}

/** What a jackling calls things and places: its own names, as the record keeps them. */
export interface Names {
  of(thing: Handle | Cell): string | undefined;
  give(thing: Handle | Cell, name: string): void;
  /** What the other calls itself, it calls it too. */
  know(other: Body): void;
}

/** A jackling or a creature. What it can do now is read on it (`me.hears`) and changed as a fact is (`me.set({ hears: 0 })`): `null` makes it as it was made. */
export interface Body extends Handle, Abilities {
  /** Of a jackling its number, of a creature the id of its thing. */
  readonly id: Id;
  /** Of a jackling: what it calls itself. */
  readonly name?: string;
  readonly at: Place;
  readonly cell: Cell;
  /** In places, from its feet up. */
  readonly tall: number;
  readonly hand: Handle | null;
  readonly alive: boolean;
  readonly names: Names;
  /** `how`: as a fact, 'drowned'. `told`: what a jackling is told, with the answer if it is the one acting. It is out of the world then. A host does not die: it goes with its phase. */
  die(how: string, told: string): void;
  /** Out of the world, alive. */
  leave(why: string): void;
}

/** One of the scene's jacklings, in the world or not. `gone` while it is not. */
export interface Jackling extends Body {
  readonly id: number;
  /** What it calls itself: from the start, the name its actor in the params gives it, else one drawn for it by the scene's chance. Viewers see it;
   *  only where the stage `tellsNames` is it told it, and the others know it. */
  readonly name: string;
  readonly role: string;
  readonly model: string;
  readonly prompt: string;
  /** Into the world, near this cell: as it is now, with its memory, if it was in before. The same as `stage.place(jackling, at)`. */
  enter(at: Cell): void;
  /** A new jackling of the same role, model and prompt, with a chat of its own: not in the world yet. */
  copy(): Jackling;
}

/** The names a fact cannot have: those of a thing's own fields, and those the record reads. */
type Known<T> = keyof { [K in keyof T as string extends K ? never : number extends K ? never : K]: T[K] };
export type Reserved = Known<Jackling> | Structure;

/** Facts as they are set: a value, a handle of a thing with an id, data of them; `null` takes one away. */
export type Settable = Facts & { [Name in Exclude<Reserved, Ability>]?: never } & { [Name in Ability]?: number | null };

export const isJackling = (thing: Handle): thing is Jackling => thing.what === JACKLING;
export const isBody = (thing: Handle): thing is Body => hasBody(thing);

/** A word with its article, as English says it: "an apple", "a tree". */
export const withArticle = (word: string): string => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

/** What happened to a thing, and `by` which jackling's act. Of a verb done to it: what was said; of `changes`: the facts as they were set; of `entered`: what came into its place; of `fell`: what fell, where it lies now; of `perished`: what went, each with what it lost. */
export interface Happened<Of extends Handle = Handle> {
  thing: Of;
  by?: Jackling;
  args?: Record<string, unknown>;
  entering?: Handle;
  fallen?: Handle[];
  perished?: Perished[];
}

/** A thing that went for a need no longer met, its `at` still where it was. `lost`: what it lost, in words: "the ground under it". */
export interface Perished { thing: Handle; lost: string }

export type { ActAnswer };

/** A sentence it returns is added to the answer of the act that caused it. */
export type Event<Of extends Handle = Handle> = { event(stage: Stage, happened: Happened<Of>): string | void }['event'];

/** A verb done to it: what comes of it. */
export type Deed<Of extends Handle = Handle> = { deed(stage: Stage, happened: Happened<Of>): ActAnswer }['deed'];

/** `appears`: placed, dropped, put, a jackling entering; of the stage, its world is built. `changes`: a fact was set. `leaves`: it is gone, or a jackling died or left. `entered`: a thing, a body or a block came into its place. `settles`: of the stage and of who is in the world, the world came to rest after an act or a timer. `fell`: of the stage, blocks or items fell a level or more, however they came to, and lie now; one that was moved on from where it fell is not among them. `perished`: of the stage, things went because something they need and cannot be without was there no more. Else one per verb done to it or moving it; as a text, the verb cannot be done to it, and that is the answer; `true`: it is done to it as usual. */
export interface Events<Of extends Handle = Handle> {
  appears?: Event<Of>;
  changes?: Event<Of>;
  leaves?: Event<Of>;
  entered?: Event<Of>;
  settles?: Event<Of>;
  fell?: Event<Of>;
  perished?: Event<Of>;
  [verb: string]: Event<Of> | Deed<Of> | string | true | undefined;
}

/** A look as a stage writes it: the shapes it wears are shape traits. */
export type LookOf<L extends Look> = Omit<L, 'shape' | 'states'> & { shape?: ShapeTrait; states?: (Omit<State, 'shape'> & { shape?: ShapeTrait })[] };

/** Steps from a thing, for the places its needs look at. */
export const BELOW: readonly Place[] = [[0, 0, -1]];
export const ABOVE: readonly Place[] = [[0, 0, 1]];
export const BESIDE: readonly Place[] = Object.values(SIDES).map(([dx, dy]) => [dx, dy, 0]);

/** What a thing can need another to be. */
export type Property = 'fertile' | 'liquid' | 'fixed' | 'soft' | 'sticky';

/** Something a thing needs around it: a block or a growth that is so, at one of the places it looks at. */
export interface Need {
  is: Property;
  /** The places, as steps from the thing: `BELOW`, or `[[0, 0, -1], [1, 0, -1]]`. A step of two numbers is a whole cell, at any height. Left out: its own cell. */
  at?: readonly Spot[];
  /** Or so many steps around each of them, at its height. */
  within?: number;
  /** What comes of it while it lacks this. Left out, it cannot be without: it is not placed, and goes at once. */
  without?: Without;
}

/** How a thing is without something it needs: `worse`, step by step, and by `better` back again once it has it, as many steps as it got worse. */
export interface Without {
  /** Seconds from one step to the next, a quarter more or less. Left out: one step, at once. */
  every?: number;
  worse: Event;
  better?: Event;
}

/** Every thing is written the same way: words for the AI, rules, its look and its events. */
export interface Thing<L extends Look = Look, Of extends Handle = Handle> {
  /** As the jacklings are told it: 'block of sand'. */
  called?: string;
  /** Further words a jackling may mean it by, never told: 'trunk'. */
  also?: string;
  /** Its letter on the map. */
  sign?: string;
  /** It cannot be taken. */
  fixed?: true;
  /** Without anything under it or beside it to hold it, it falls. Usually it does. */
  falls?: boolean;
  liquid?: true;
  /** Nothing can stand on it. */
  soft?: true;
  /** Crops and the like grow on it. */
  fertile?: true;
  /** What it needs around it, all of it: `[{ is: 'fertile', at: BELOW }, { is: 'liquid', within: 5, without: { … } }]`. */
  needs?: readonly Need[];
  /** Of a growth: it covers what lies in it, as high wheat does. A jackling sees that only from one step away, from further off the growth alone; who stands there is seen. */
  covers?: true;
  /** It holds the blocks beside it, and hangs on them. */
  sticky?: true;
  floats?: true;
  /** Of a creature: what it can do. */
  abilities?: Able;
  /** Of a creature: it wakes nobody as it comes into sight. A jackling notices it when it looks, or with what it is told next. */
  quiet?: true;
  /** It is a seat: how high one sits on it, in levels, facing as it is turned. Without, one does not sit on it. */
  seat?: number;
  /** What a jackling notices about it, if anything: `close`, looked at closely or held. Of a body, itself too: it is `by` then. */
  seen?(stage: Stage, seeing: { thing: Of; by: Body; close: boolean }): string | undefined;
  look?: LookOf<L>;
  on?: Events<Of>;
}

export type BlockThing = Thing<BlockLook>;
export type BodyThing = Thing<Look, Body> & { needs?: never };

/** Without anything under it or beside it to hold it, it falls. */
export const falls = (thing: Thing): boolean => thing.falls !== false && !thing.liquid;

/** Every text a stage gives: as it is, or made when it is needed. */
export type Text = string | ((stage: Stage, jackling: Jackling) => string);

export type VerbLook = Omit<ActLook, 'holds'> & { holds?: ShapeTrait };

/** What a verb done to a thing is done to. */
export interface Target {
  called: string;
  thing: Handle;
  /** Where it is, or what is pointed at. */
  at: Place;
  cell: Cell;
  inHand: boolean;
}

/** Where a jackling points: the cell and place, or its hand, and the things there it may mean. */
export interface Pointed {
  cell: Cell;
  at: Place;
  hand: boolean;
  things: Target[];
}

/** `what`: only the things that fit these words. `within`: how far it points; usually its reach, which is checked in height too, at `height` if given. */
export interface Pointing { what?: string; within?: 'reach' | 'sight' | 'anywhere'; height?: number }

/** Where a step lands, or the block in its way; at the `edge` the world ends. */
export type Step = { to: Place } | { wall: Handle } | { edge: true };

/** The way a thing takes to where it ends, and the seconds it takes. */
export interface Route { path: Position[]; over?: number }

/** What a verb asks for. A number's limit may be an ability: that of whoever has the tool. Who has none that fits, as with `min: 1, max: 'jumps'` one that jumps 0, does not get the tool. */
export type VerbArgs = Args<number | Ability>;

/** A tool its jacklings call by its name, there because a phase offers it. `about`: all they are told of it. */
export interface Verb<A extends VerbArgs = any> extends Made<'verb'> {
  args: A;
  /** No role can be without it. */
  needed?: true;
  /** The act and its answer are kept from viewers until a phase that reveals. */
  secret?: true;
  look?: VerbLook;
  /** Done to a thing, which it points at: each thing says by its event of the verb's name what happens. */
  to?: 'thing';
  /** Of a verb done to a thing, as a sentence says it before the thing: "sit on". Usually its name. */
  called?: string;
  /** Of a verb done to a thing: it can be done where one stands too, at no thing, with its arguments left out; what that is, as the jackling is told: "on the ground". `does` gets no target then. */
  alone?: string;
  /** Of a verb done to a thing: whether `does` does it to a thing that has no event for it. */
  usually?(thing: Thing, what: string): boolean;
  /** What it does. Of a verb done to a thing, how it usually goes: the thing's event then follows. What it moves, and what its answer says it acted `on` without moving it, hears of it: the event of its name fires on each, with its args. */
  does?(stage: Stage, me: Jackling, args: Given<A>, target: Target): Acted | Promise<Acted>;
}

/** What a verb's code comes to: `on`, what it acted on without moving it. */
export type Acted = ActAnswer & { on?: Handle[] };

/** Of a trait's options: a value, or what it is by the stage's own settings. */
export type Option<Value> = Value | ((chosen: Record<string, any>) => Value);

/** The stage as its rules get it. */
export interface Stage extends Timers {
  readonly chosen: Record<string, any>;
  /** The jacklings the scene's actors make, in their order: none is in the world until it enters. */
  readonly jacklings: readonly Jackling[];
  readonly seed: number;
  /** When the scene began, as its start line says: the time of day is this and `time`. */
  readonly began: Date;
  /** The kind of the phase that runs. */
  readonly phaseNow: string | undefined;
  /** Why each phase that is over ended, in the order they ended: how the scene went so far. */
  readonly endings: readonly string[];
  /** What the stage is about, as its card says. */
  readonly about: string;
  /** The phase that runs goes on after its own line, and did not begin now. */
  readonly resumed: boolean;
  /** Seconds since the scene began, and until the time of the phase that runs is up, or the scene's, if that comes first. */
  readonly time: number;
  readonly left: number | null;
  /** The most the whole scene runs, in minutes, as the person set it, and the seconds until they are up. */
  readonly minutes: number;
  readonly sceneLeft: number;
  /** The stage's timers of the run of this phase, which goes on: they run while it runs, wait while it waits, and are gone when it ends. A phase begun again starts with none. */
  phase(kind: string): Timers;
  /** The phase of this kind begins, fresh: whatever goes on in its line ends, and its line goes on from it. Of a phase's line, only while that phase goes on; it waits meanwhile. Throws for a phase the scene does not have, or one whose line does not go on. */
  begin(kind: string, why?: string): void;
  /** The phase of this kind ends, if it goes on, with all going on in its own line: `why`. Its line goes on, or after its last, the phase whose line it is goes on. Throws for a phase the scene does not have. */
  end(kind: string, why: string): void;
  /** A block, an item, a growth or a creature, as its thing says. Where a block is, that block becomes this thing: its angles, facts and names stay, its old handle is gone. Where something grows, a growth takes its place. Throws where the thing lacks what it `needs`: see `stays`. */
  place(thing: string, at: Spot, how?: { turn?: number; tilt?: number } & Facts): Handle;
  /** A jackling enters, near the cell: see `Jackling.enter`. */
  place(jackling: Jackling, at: Cell): void;
  /** Its value, by the settings of this scene. */
  option<Value>(option: Option<Value>): Value;
  /** Every thing of the stage, by its name. */
  things(): ReadonlyMap<string, { what: string; thing: Thing }>;
  /** `route`: the way it took before it was gone, out of sight. */
  remove(thing: Handle, route?: Route): void;
  block(at: Place): Handle | undefined;
  /** What grows at a place: on the block below it, around what is in it. */
  growth(at: Place): Handle | undefined;
  /** What a block is seen as from above: what grows on it, else itself. */
  surface(at: Place): Handle | undefined;
  /** The things of a cell's blocks, by name, from below. */
  column(cell: Cell): [z: number, kind: string][];
  /** Its blocks by level, from the top, each as its surface, in words: "3 wood, 1 to 2 soil"; `below` a level only. */
  levels(cell: Cell, below?: number): string;
  /** One above the top block of a cell; 0 where there is none. */
  height(cell: Cell): number;
  top(cell: Cell): string | undefined;
  open(at: Place): boolean;
  standable(spot: Spot): boolean;
  /** Up to `up` levels higher, or as high as it climbs. */
  stepTo(body: Body, cell: Cell, up?: number): Step;
  thingOf(thing: Handle | string): Thing | undefined;
  called(thing: Handle | string): string;
  /** What it is called, with its article: "an apple". */
  a(thing: Handle | string): string;
  items(spot: Spot): Handle[];
  /** The items in a cell, from below. */
  lying(cell: Cell): Handle[];
  /** Into a hand: a thing that lies, one another holds, a block from its place, or a new one of a thing. What the hand held before is no more. */
  hold(body: Body, thing: Handle | string, route?: Route): Handle;
  /** Let go at a free place, from wherever it is: where it came to rest, its fall added to the route; null when it is lost out of the world. */
  drop(thing: Handle, spot: Spot, route?: Route): Place | null;
  /** Let go or placed there, it stays: it neither falls nor goes for what it lacks. */
  stays(thing: Handle | string, at: Place): boolean;
  /** Everyone alive in the world: jacklings, creatures, and a host that stands in it (see HostOf). */
  bodies(): Body[];
  /** The jacklings alive in the world now: those who play. */
  present(): Jackling[];
  /** Every jackling in the world is quiet now: it ended its turn, or waits, and nothing told it since would wake it. */
  readonly quiet: boolean;
  /** Who is there, or in the way of one as `tall`, `but` one. */
  bodyAt(spot: Spot, of?: { tall?: number; but?: Body }): Body | undefined;
  /** Who is in a cell, from below. */
  bodiesIn(cell: Cell): Body[];
  move(body: Body, spot: Spot): void;
  turn(body: Body, step: readonly [dx: number, dy: number]): void;
  /** `about`: of several not yet read with the same one, only the first is told. */
  tell(body: Body, text: string, how?: { about?: string }): void;
  /** To the host of the phase that runs (see HostOf); without one, to nobody. */
  tellHost(text: string): void;
  /** What the host of the phase that runs is called: its setting's title. */
  readonly hostName: string | undefined;
  /** Whether `text` is new to it: true the first time, and again once its mind summarised its conversation. Asked, it counts as told. For what is explained only once, as what the signs of a map mean. */
  once(me: Body, text: string): boolean;
  point(me: Body, where: string, how?: Pointing): Pointed | string;
  /** What it sees, as the stage's sight writes it: all around; a cell looked at closely; or what is `new` since it was told last. */
  view(me: Body, of?: Cell | 'new'): string;
  sees(body: Body, cell: Cell): boolean;
  /** A cell as a body is told it: "(3, 4)", or "(2 east, 1 north)". */
  said(body: Body, cell: Cell): string;
  where(body: Body): string;
  /** Where it stands once the world has settled, as after what it did; nothing once it is dead. */
  standing(body: Body): string;
  /** `inside`: within a sentence. */
  who(me: Body, body: Body, inside?: boolean): string;
  square(size: number, middle?: Cell): Cell[];
  disc(radius: number, middle?: Cell): Cell[];
  next(cell: Cell, way: string): Cell;
  /** In [0, 1), from the scene's seed; with numbers, a whole number from `from` to under `to`. */
  random(from?: number, to?: number): number;
  /** Viewers are shown one of the stage's effects. */
  effect(what: string, more?: { at?: Position; thing?: Handle; text?: string; over?: number }): void;
  /** A text for viewers at a place; jacklings never see it. */
  mark(at: Place, text: string): Handle;
  /** Facts of the stage itself. */
  set(facts: Settable): void;
  fact(name: string): unknown;
  /** Done by itself after every act and timer. */
  settle(): void;
}
