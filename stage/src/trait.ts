// Traits: the pieces a stage is put together from, each made by its kind's maker, `trait.verb()` and the like: a verb, a thing, a shape, an
// effect, a sight or a phase. A trait brings what it needs, the traits it brings and what it adds to every jackling,
// so a stage has it all by picking the trait. A JackPack exports their makers.

import { traitKey, type Trait as HostTrait, type TraitAbout, type TraitKind } from '@jacklings/host';
import type { BlockLook, EffectLook, Shape, StageLook } from '@jacklings/looks';
import { BLOCK, CREATURE, GROWTH, ITEM } from '@jacklings/record';
import type { PhaseOf } from './define.ts';
import type { Body, BodyThing, Cell, Event, Events, Option, Stage, Thing, Verb, VerbArgs } from './sdk.ts';

/** What a trait adds to every jackling: its look, its events, and what others and itself notice about it. */
export type JacklingPart = Pick<BodyThing, 'look' | 'on' | 'seen'>;

/** What a trait adds to the stage itself: what of its look is drawn from which of its facts, and its events. */
export interface StagePart { look?: StageLook; on?: Events }

/** A trait another brings: made, with the options it gives it; or by its maker, as it usually is, unless the stage picks it: a maker whose options may be left out. */
export type Brought = Trait | Maker<Trait, []>;

/** What every trait may have besides its parts: the traits it brings, and what it adds to every jackling and to the stage. */
export interface Needs {
  brings?: readonly Brought[];
  jackling?: JacklingPart;
  stage?: StagePart;
}

/** A trait as its maker made it. `brings`: the traits it brings, the shapes it wears among them. */
export interface Made<Kind extends TraitKind> extends HostTrait {
  kind: Kind;
  maker: Maker;
  brings: readonly Brought[];
  jackling?: JacklingPart;
  stage?: StagePart;
}

export type ThingDefinition = Needs & (({ what: typeof BLOCK } & Thing<BlockLook>) | ({ what: typeof ITEM | typeof GROWTH } & Thing) | ({ what: typeof CREATURE } & BodyThing));
/** A block, an item, a growth or a creature, placed by its name. */
export type ThingTrait = Made<'thing'> & Thing & { what: typeof BLOCK | typeof ITEM | typeof GROWTH | typeof CREATURE };

export interface ShapeTrait extends Made<'shape'> { shape: Shape }

/** Something viewers are shown when nothing in the world changes, by its name: `stage.effect(name)`. */
export interface Effect extends Made<'effect'> { look: EffectLook }

/** A way to see: what a jackling is told it sees, as the AI reads it. */
export interface SightDefinition extends Needs {
  /** Places are told by where they are on the map, "(3, 4)", else by the steps to them. */
  located: Option<boolean>;
  /** What it sees all around, or of one cell looked at closely, or what is `new` since it was told last, as after it moved. */
  view(stage: Stage, me: Body, of?: Cell | 'new'): string;
  /** What changed in its sight while it did nothing, if anything did, and whether that is worth waking for. `keep`: it is told it now. */
  news(stage: Stage, me: Body, keep: boolean): { told: string; startles: boolean } | undefined;
  /** It moved, a step of its way or all of it: what it passes and sees only from near, it is told with what is `new`. */
  passes?(stage: Stage, me: Body): void;
}
export type Sight = Made<'sight'> & Omit<SightDefinition, keyof Needs>;

/** A stretch of a scene, as a trait: its maker gives the phase itself, of the trait's name as its kind, so a stage puts it among its phases where it runs. */
export interface PhaseTrait extends Made<'phase'> { phase: Omit<PhaseOf, 'kind' | 'trait'> }

/** Makes a phase: `kind` names it otherwise, for a stage that has two of it. */
export type PhaseMaker<Options extends object = {}> = ({} extends Options ? (options?: Options & { kind?: string }) => PhaseOf : (options: Options & { kind?: string }) => PhaseOf) & TraitAbout & { kind: 'phase' };

export type Trait = Verb | ThingTrait | ShapeTrait | Effect | Sight | PhaseTrait;

/** Makes a trait, with the options its definition takes: none, ones it may leave out, or ones it needs. One maker
 * makes one trait of the same options, each the same value: `map({ located: true })` twice is one sight. */
export type Maker<Made extends Trait = Trait, Options extends [options?: object] = any> = ((...options: Options) => Made) & TraitAbout & { kind: Made['kind'] };

export type VerbDefinition<A extends VerbArgs> = Needs & Omit<Verb<A>, keyof Made<'verb'> | 'args'> & { args?: A };

/** The shapes a look wears. */
export function worn(look: { shape?: ShapeTrait; states?: readonly { shape?: ShapeTrait }[]; holds?: ShapeTrait } | undefined): ShapeTrait[] {
  return [look?.shape, look?.holds, ...look?.states?.map(state => state.shape) ?? []].flatMap(shape => shape ?? []);
}

/** Options left out are none: of each, the same values. */
function same(one: object | undefined, other: object | undefined): boolean {
  const [these, those] = [Object.entries(one ?? {}), other ?? {}] as const;
  return these.length === Object.keys(those).length && these.every(([key, value]) => Object.hasOwn(those, key) && (those as Record<string, unknown>)[key] === value);
}

/** A trait of this kind and name, as its options make it: `define` is asked as it is made, so traits can bring each other.
 *  `gives`: what the maker gives, of its options, by making the trait; else the trait. */
function maker(kind: TraitKind, name: string, about: string, define: (...options: any[]) => Needs, gives?: (make: (options?: object) => Trait, options: any) => unknown): Maker {
  const made: [options: object | undefined, trait: Trait][] = [];
  const given = (options?: object) => (gives ? gives(make, options) : make(options));
  const make = (options?: object): Trait => {
    const found = made.find(([given]) => same(given, options));
    if (found) return found[1];
    const { brings = [], ...parts } = define(options);
    const { look, jackling } = parts as { look?: Parameters<typeof worn>[0]; jackling?: JacklingPart };
    const one = { ...kind === 'verb' && { args: {} }, ...parts, kind, name, about, maker: given, brings: [...brings, ...worn(look), ...worn(jackling?.look)] } as unknown as Trait;
    made.push([options, one]);
    return one;
  };
  return Object.defineProperties(given, { name: { value: name }, kind: { value: kind, enumerable: true }, about: { value: about, enumerable: true } }) as unknown as Maker;
}

/** Makes a trait's maker, by its kind: `trait.verb('walk', 'Walk a path.', () => ({ does … }))`, `trait.thing('tree', 'A tree.', ({ thirst }: Growing = {}) => ({ … }))`.
 * What it is for, `about`, is the same whatever its options. */
export const trait = {
  verb: <const A extends VerbArgs = {}, Options extends [options?: object] = [], More extends object = {}>(name: string, about: string, define: (...options: Options) => VerbDefinition<A> & More) =>
    maker('verb', name, about, define) as Maker<Verb<A> & More, Options>,
  thing: <Options extends [options?: object] = []>(name: string, about: string, define: (...options: Options) => ThingDefinition) =>
    maker('thing', name, about, define) as Maker<ThingTrait, Options>,
  shape: <Options extends [options?: object] = []>(name: string, about: string, define: (...options: Options) => Needs & { shape: Shape }) =>
    maker('shape', name, about, define) as Maker<ShapeTrait, Options>,
  effect: <Options extends [options?: object] = []>(name: string, about: string, define: (...options: Options) => Needs & { look: EffectLook }) =>
    maker('effect', name, about, define) as Maker<Effect, Options>,
  sight: <Options extends [options?: object] = []>(name: string, about: string, define: (...options: Options) => SightDefinition) =>
    maker('sight', name, about, define) as Maker<Sight, Options>,
  phase: <Options extends object = {}>(name: string, about: string, define: (options: Options) => Needs & { phase: PhaseTrait['phase'] }) =>
    maker('phase', name, about, define, (make, { kind = name, ...options }: { kind?: string } = {}): PhaseOf => {
      const one = make(options) as PhaseTrait;
      return { kind, ...one.phase, trait: one };
    }) as unknown as PhaseMaker<Options>,
} satisfies Record<TraitKind, unknown>;

const said = ({ kind, name }: TraitAbout): string => `the ${kind} "${name}"`;

/** The traits a stage has: those it picks, then what they bring. A kind and a name is one trait: the one the stage picks, else the one its traits bring,
 * which must all bring the same one. One they bring by its maker is made as it usually is. */
export function gathered(picked: readonly Trait[]): Trait[] {
  const found = new Map<string, { one: Trait; by?: Trait }>();
  for (const one of picked) {
    const before = found.get(traitKey(one))?.one;
    if (before && before !== one) throw new Error(`Two different ${one.kind}s are called "${one.name}": make it once, and pick that one.`);
    found.set(traitKey(one), { one });
  }
  const all = [...found.values()].map(({ one }) => one);
  for (let at = 0; at < all.length; at++) {
    const by = all[at]!;
    for (const brought of by.brings) {
      const before = found.get(traitKey(brought));
      if (before && !before.by) continue;
      const one = typeof brought === 'function' ? brought() : brought;
      if (before) {
        if (before.one !== one) throw new Error(`${said(one).replace(/^t/, 'T')} is brought twice, differently: by ${said(before.by!)} and by ${said(by)}. Pick the one the stage has.`);
        continue;
      }
      found.set(traitKey(one), { one, by });
      all.push(one);
    }
  }
  return all;
}

const EVENTS = ['appears', 'changes', 'leaves', 'entered', 'settles', 'fell', 'lacks', 'regains'] as const;

/** What `whose` is by all these parts: the look all bring, each part said once, and their events, which all happen; a verb done to it is the deed of one. */
function joined(whose: string, owners: readonly (readonly [owner: string, part: { look?: object; on?: Events } | undefined])[]): { look: Record<string, unknown>; on: Events } {
  const look: Record<string, unknown> = {}, said: Record<string, string> = {}, deeds: Events = {}, doers: Record<string, string> = {};
  for (const [owner, part] of owners) {
    for (const [name, value] of Object.entries(part?.look ?? {})) {
      if (Object.hasOwn(look, name) && JSON.stringify(look[name]) !== JSON.stringify(value)) throw new Error(`The look of ${whose} has two "${name}": of ${said[name]} and of ${owner}.`);
      look[name] = value;
      said[name] = owner;
    }
    for (const [name, deed] of Object.entries(part?.on ?? {})) {
      if ((EVENTS as readonly string[]).includes(name)) continue;
      if (Object.hasOwn(deeds, name)) throw new Error(`The event of ${whose} "${name}" is defined twice: by ${doers[name]} and by ${owner}.`);
      deeds[name] = deed;
      doers[name] = owner;
    }
  }
  const on: Events = { ...deeds };
  for (const name of EVENTS) {
    const all = owners.flatMap(([, part]) => part?.on?.[name] ?? []) as Event[];
    if (all.length) on[name] = (stage, happened) => all.map(event => event(stage, happened)).filter(Boolean).join(' ') || undefined;
  }
  return { look, on };
}

/** What every jackling is: the stage's own, with what its traits add; what is noticed is all of it. */
export function jacklingOf(traits: readonly Trait[], own: BodyThing): BodyThing {
  const owners = [...traits.map(one => [said(one), one.jackling] as const), ['the stage', own] as const], { look, on } = joined('a jackling', owners);
  const noticed = owners.flatMap(([, part]) => part?.seen ?? []);
  const seen: BodyThing['seen'] = (stage, seeing) => noticed.map(one => one(stage, seeing)).filter(Boolean).join(' ') || undefined;
  return { ...own, ...noticed.length && { seen }, ...Object.keys(look).length && { look: look as BodyThing['look'] }, on };
}

/** The stage's own look and events, with what its traits add. */
export function stageOf(traits: readonly Trait[], own: StagePart): Required<StagePart> {
  return joined('the stage', [...traits.map(one => [said(one), one.stage] as const), ['the stage', own]]);
}

