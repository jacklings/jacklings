// What a stage declares, what whoever runs it asks of it, and what it asks back. The stage writes what
// happens to its things; whoever runs it owns the record and writes what the minds are told and answer.
// A stage run directly and one in the sandbox are the same StageDefinition and Stage.

import type { CardText } from './card.ts';
import type { Icon, Looks } from '@jacklings/looks';
import type { Trait } from './trait.ts';
import { SAVINGS, USUAL_SAVING, isSaving, type Change, type Effect, type Ending, type Enter, type Actor, type Exit, type Phase as Marked, type Position, type Saving, type Section, type ThingState } from '@jacklings/record';

export type { Actor };

/** The host interface a built stage or lens and whoever runs it keep to. */
export const API = 15;

/** `about`: with the other settings about the jacklings. `more`: behind "more". An `ai` is a model as a jackling's is, `<ai>/<model>`:
 *  without one, the scene takes this computer's usual AI, as an actor without a model does. */
export type Setting = { title: string; about?: 'jacklings'; more?: true; hint?: string } & (
  | { type: 'number'; usual: number; min?: number; max?: number }
  | { type: 'switch'; usual: boolean }
  | { type: 'choice'; usual: string; options: readonly string[] }
  | { type: 'choices'; usual: readonly string[]; options: readonly string[] }
  | { type: 'text'; usual: string }
  | { type: 'ai'; usual?: undefined });

export type Settings = Record<string, Setting>;

/** Code that knows no stage gets it untyped. */
export type Chosen<S extends Settings> = 0 extends 1 & S ? Record<string, any> : {
  [K in keyof S]: S[K] extends { type: 'number' } ? number
    : S[K] extends { type: 'switch' } ? boolean
    : S[K] extends { type: 'choices' } ? string[]
    : string;
};

export function usual<S extends Settings>(settings: S): Chosen<S> {
  return Object.fromEntries(Object.entries(settings).map(([name, setting]) =>
    [name, Array.isArray(setting.usual) ? [...setting.usual] : setting.usual ?? ''])) as Chosen<S>;
}

/** A part the jacklings play, how many of them may play it, and how many a first cast has (`usual`, else `least`); its `icon` shows beside its jacklings, as a verb's does beside its acts.
 * What they know and are told first, the stage says (see Stage.briefing). */
export interface Role { title: string; least: number; most: number; usual?: number; icon?: Icon }

/** The role of a stage that declares none. */
export const ROLES: Record<string, Role> = { jackling: { title: 'Jackling', least: 1, most: 8 } };

/** How long a scene of a stage runs, in minutes: as usual, and at the least. The person sets it for each scene, at least `least`. */
export interface Minutes { usual: number; least: number }

/** All a scene starts with: the stage's settings, its cast of actors, how early their minds sum up their conversations, and the most it runs, in minutes. */
export interface Params { settings: Record<string, unknown>; cast: Actor[]; saving: Saving; minutes: number }

/** What a scene starts with when it is given nothing: each setting as usual, each role played by as few as may play it,
 * or as many as usually do, on this model, with no prompt of their own, for the usual minutes. */
export function usualParams(definition: Pick<StageDefinition, 'roles' | 'minutes'>, model: string): Params {
  const cast = Object.entries(definition.roles).map(([role, { least, usual = least }]) => ({ role, model, prompt: '', count: usual })).filter(({ count }) => count > 0);
  return { settings: {}, cast, saving: USUAL_SAVING, minutes: definition.minutes.usual };
}

const playSaid = (count: number): string => (count === 1 ? '1 jackling plays' : `${count} jacklings play`);

/** One reason params do not fit a stage: its text, and what it concerns. `actor`: the index of the actor it is about; `setting`: the setting's name; `role`: the role whose count is wrong. None of them: the params as a whole. */
export interface Problem { text: string; actor?: number; setting?: string; role?: string }

/** The letters a jackling's name has at most. */
export const MOST_NAME = 40;

/** A problem as one text, with the actor it is about in front. */
export const problemSaid = ({ text, actor }: Problem): string => (actor === undefined ? text : `Actor ${actor + 1}: ${text}`);

/** Why these params do not fit the stage: none when they fit. */
export function problems({ settings, roles, minutes }: Pick<StageDefinition, 'settings' | 'roles' | 'minutes'>, params: { settings: Record<string, unknown>; cast: readonly Pick<Actor, 'role' | 'count' | 'names'>[]; saving?: unknown; minutes?: unknown }): Problem[] {
  const found: Problem[] = Object.keys(params.settings).filter(name => !Object.hasOwn(settings, name))
    .map(setting => ({ text: `This stage has no setting "${setting}".`, setting }));
  if (params.saving !== undefined && !isSaving(params.saving)) found.push({ text: `Token saving is one of: ${SAVINGS.join(', ')}.` });
  if (params.minutes !== undefined && !(Number.isInteger(params.minutes) && (params.minutes as number) >= minutes.least)) found.push({ text: `A scene of this stage runs a whole number of minutes, at least ${minutes.least}, not ${String(params.minutes)}.` });
  const named = new Set<string>();
  params.cast.forEach(({ role, count, names = [] }, actor) => {
    if (!Object.hasOwn(roles, role)) found.push({ text: `Plays "${role}", a role this stage does not have: its roles are ${Object.keys(roles).join(', ')}.`, actor });
    if (!Number.isInteger(count) || count < 1) found.push({ text: `Has a count of ${count}: a count is a whole number, 1 or more.`, actor });
    if (names.length > count) found.push({ text: `Has ${names.length} names for ${count} jacklings.`, actor });
    for (const name of names) {
      if (!name.trim()) found.push({ text: 'Has an empty name.', actor });
      else if (name.length > MOST_NAME) found.push({ text: `Has the name "${name.slice(0, MOST_NAME)}…": a name has at most ${MOST_NAME} letters.`, actor });
      else if (named.has(name)) found.push({ text: `Has the name "${name}", which another jackling has already.`, actor });
      named.add(name);
    }
  });
  for (const [role, { title, least, most }] of Object.entries(roles)) {
    const count = params.cast.filter(one => one.role === role).reduce((sum, one) => sum + (Number.isInteger(one.count) && one.count > 0 ? one.count : 0), 0);
    if (count > most) found.push({ text: `At most ${playSaid(most)} the role ${title}, not ${count}.`, role });
    else if (count < least) found.push({ text: `At least ${playSaid(least)} the role ${title}, not ${count}.`, role });
  }
  return found;
}

/** What a jackling's mind is told first: what it knows (its system prompt), and its role's first words. */
export interface Briefing { knows: string; brief: string }

/** What is there before anything happens, as the start line holds it. */
export interface Scenery { blocks: Section[]; things: ThingState[] }

/** An AI of the scene: the `who` of its lines, and the model it thinks with. */
export interface Mind { id: number; model: string }

/** One of the scene's jacklings: what it plays, as an actor of the params says. `name`: the name the actor gives it, else one drawn for it by the scene's chance. */
export interface Jackling extends Mind, Omit<Actor, 'count' | 'names'> {
  /** Also the `id` of its thing. The minds are numbered from 1: the jacklings in the order of the params' actors, `count` of each; copies and hosts after, as they are made. */
  id: number;
  name: string;
}

/** `min`, `max`: the least and the most it may be, which whoever is asked for it is told. `Limit`: what a limit is said as. */
export type Arg<Limit = number> =
  | { type: 'number'; about?: string; min?: Limit; max?: Limit; whole?: true; optional?: true }
  | { type: 'text'; about?: string; optional?: true }
  | { type: 'one of'; options: readonly string[]; about?: string; optional?: true };

export type Args<Limit = number> = Record<string, Arg<Limit>>;

type GivenOne<A extends Arg<unknown>> = A extends { type: 'number' } ? number
  : A extends { type: 'one of'; options: readonly (infer O)[] } ? O
  : string;

export type Given<A extends Args<unknown>> =
  { [K in keyof A as A[K] extends { optional: true } ? never : K]: GivenOne<A[K]> }
  & { [K in keyof A as A[K] extends { optional: true } ? K : never]?: GivenOne<A[K]> };

/** `about` is all the jackling is told of it. How it is shown is in the stage's looks, under `act <its name>`. */
export interface Tool<A extends Args<unknown> = Args> {
  about: string;
  args: A;
  /** Its act and its answer are kept from viewers until a phase that reveals. */
  secret?: true;
}

/** `on`: the things it works on, if only some. */
export type VerbAbout = Pick<Tool, 'about' | 'secret'> & { on?: string[] };

type Unplaced<Thing> = Thing extends unknown ? Omit<Thing, 't' | 'of'> : never;

/** A line as a stage writes it: when it happened and what it is of, whoever owns the record says. */
export type Written = Unplaced<Enter | Change | Exit | Effect>;

export const WRITTEN = ['enter', 'change', 'exit', 'effect'] as const satisfies readonly Written['type'][];

/** `about`: of several not yet read with the same one, only the first is told. `quiet`: it does not end a rest. */
export interface Telling { about?: string; quiet?: boolean; secret?: true }

/** Where a host stands, and the compass degrees it faces. */
export interface Placed { at: Position; turn?: number }

export interface Host {
  /** Unix ms: when the scene began, as its start line says. The time of day is this and `now()`. */
  readonly began: number;
  /** A thing enters, changes or exits, or an effect is shown. Gives the line's number, to be the cause of others (see `because`). Throws if the record would not be sound. */
  write(line: Written): number;
  /** A message to a jackling: a `told` line, written now. A text worked out when it is read is written then. Nothing is told to one whose mind is gone. */
  tell(who: number, text: string | (() => string), how?: Telling): void;
  /** Until the function it gives is called, all the stage writes, tells and sets timers in is of this line; without a line, of none. Closed in the reverse order of opening. */
  because(line?: number): () => void;
  /** By the stage's rules, the phase of this kind begins, fresh: whatever goes on in its line ends, and its line goes on from it. Its line is the scene's, or that of a phase going on, which waits meanwhile. Throws, at once, for a phase the scene does not have, or one whose line does not go on. */
  begin(kind: string, why?: string): void;
  /** By the stage's rules, the phase of this kind ends, with all going on in its own line: `why` it ended. Its line goes on; after the scene's last, the scene ends. Whether it goes on, and so ends; throws for a phase the scene does not have. */
  end(kind: string, why: string): boolean;
  /** The jacklings the params make, none in the world yet. A jackling comes in by its `enter` line, and goes by its `exit`. */
  readonly jacklings: readonly Jackling[];
  /** A new jackling that plays what this one plays, with a chat of its own: not in the world yet. */
  copy(who: number): Jackling;
  /** A host: the AI the stage's `ai` setting of this name gives, a mind with a chat of its own. `placed`: where it stands, for viewers to see it; without, it has no body.
   *  It takes part at once: it knows and is told first what `first` says, acts with its own tools (Stage.tools), and is told what the stage tells it.
   *  Gives its number; throws for a setting that is not an `ai`. */
  mind(setting: string, first: Briefing, placed?: Placed): number;
  /** In [0, 1), from the scene's seed. */
  random(): number;
  /** Seconds since the scene began. */
  now(): number;
  /** The most the whole scene runs, in minutes, as its params say. */
  readonly minutes: number;
  /** Seconds until the time of the phase going on is up, or the scene's, if that comes first; null while no phase goes on. */
  left(): number | null;
  /** `what` runs with the cause that was in force when it was set. The function it gives calls it off. */
  after(seconds: number, what: () => void): () => void;
  /** Whether every jackling in the world is quiet now: its turn ended, or it waits, with nothing told that would wake it. */
  quiet(): boolean;
}


export interface Stage {
  /** Asked once, before anything else: what is there before anything happens, for the start line. From then on the stage writes what happens. */
  scenery(): Scenery;
  /** Of a jackling that has just entered for the first time. */
  briefing(who: number): Briefing;
  /** What a jackling is told as the phase begins, or as it enters in it. */
  opening(who: number): string;
  /** What a jackling is told after it ended a turn. */
  senses?(who: number): string;
  tools(who: number): Record<string, Tool>;
  /** `line`: the act's own, which is the cause in force until this returns; one that answers later opens it again with `because`. The answer is told as the last line of the act to its jackling. */
  act(who: number, tool: string, args: Record<string, unknown>, line: number): ActAnswer | Promise<ActAnswer>;
  /** A phase runs, after its line and before its jacklings are told of it: `why`, of all but the first. */
  begins?(phase: Phase, why: string | undefined, run: Run): void;
  /** Of a phase that `starts`, as its line reaches it: whether it runs. */
  starts?(phase: Phase): boolean;
  /** The phase going on ends, not by the stage's rules: the stage may do what it does then, and give its own reason in place of `why`. */
  ends?(by: Ending, why: string): string | void;
  /** A jackling's mind summarised its conversation: what it was told before may be gone from it. */
  compacted?(who: number): void;
  /** Every jackling in the world went quiet: the stage may end its phase. */
  quieted?(): void;
  /** How the scene came out, once its last phase is done. */
  outcome(): string;
}

/** How a phase comes to run. `going`: the kinds of the phases going on, the scene's line first and this one last, each before it waiting for the line of the one after. `resumed`: it goes on after its own line, else it begins fresh. `left`: its seconds left. */
export interface Run { going: string[]; resumed: boolean; left: number }

/** What an act comes to. `refused`: nothing happened. `rests`: its jackling waits until something happens, then is answered. */
export interface ActAnswer { told: string; refused?: true; rests?: true }

/** A stretch of a scene: whoever runs it begins the scene's line in turn, and the scene ends with its last. A phase's own line begins only by the stage's rules. */
export interface Phase extends Omit<Marked, 'phases'> {
  /** The verbs it offers, by name. */
  verbs: readonly string[];
  /** Why no other verb can be done now, as a jackling is told that tries one. */
  notNow?: string;
  /** It runs only when the stage says so: as its line reaches it, or while the phase whose line it is runs. */
  starts?: true;
  phases?: Phase[];
}

/** What a stage writes of itself: its card's text, and what is its own: how its world works (`rules`, plain texts), when
 * a scene ends by itself (`ends`), and who wins, if anyone does (`wins`). */
export interface StageText extends CardText {
  teaser: string;
  rules: string[];
  ends: string;
  wins?: string;
}

export interface StageDefinition<S extends Settings = any> extends StageText {
  /** All a scene plays by that the person may choose: none but these, and how long it runs. */
  settings: S;
  minutes: Minutes;
  roles: Record<string, Role>;
  /** As the verbs its phases offer with these settings show. */
  looks(chosen: Chosen<S>): Looks;
  verbs(chosen: Chosen<S>): Record<string, VerbAbout>;
  /** The scene's line, one after another, each with its own line; no two are of one kind: as these settings make it, for a scene of these minutes. */
  phases(chosen: Chosen<S>, minutes: number): Phase[];
  create(chosen: Chosen<S>, host: Host): Stage;
}

/** A stage as its module exports it by default: also the traits it has with the usual settings, those it picks and what they bring. */
export interface ExportedStage<S extends Settings = any> extends StageDefinition<S> {
  traits: readonly Trait[];
}
