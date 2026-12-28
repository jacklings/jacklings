// What a lens declares and what it is given. A lens reads a finished scene and makes a layer of it, of the kinds it
// says it makes, from the record and what other lenses made of the kinds it says it uses; with no files, network,
// clock or AI logins: one question at a time to an AI its runner picks.

import { byMade, compactionsOf, isShown, ofRecord, recordHash, type Bundle, type Shown, type Shows } from '@jacklings/scene';
import type { CardText } from './card.ts';

/** A part whose name ends in `?` may be missing. `anything`: whatever JSON holds. */
export type Shape = 'text' | 'number' | 'switch' | 'anything' | readonly [Shape] | { readonly [part: string]: Shape };

export type Answer<S> = S extends 'text' ? string : S extends 'number' ? number : S extends 'switch' ? boolean : S extends 'anything' ? unknown
  : S extends readonly [infer One] ? Answer<One>[]
  : { -readonly [K in keyof S as K extends `${string}?` ? never : K]: Answer<S[K]> } & { -readonly [K in keyof S as K extends `${infer Part}?` ? Part : never]?: Answer<S[K]> };

export const isShape = (value: unknown): value is Shape => value === 'text' || value === 'number' || value === 'switch' || value === 'anything'
  || (Array.isArray(value) ? value.length === 1 && isShape(value[0]) : !!value && typeof value === 'object' && Object.values(value).every(isShape));

/** The value as its shape promises it: a part that may be missing and is `null` is left out. Undefined if it does not fit. */
export function fitted(shape: Shape, value: unknown): unknown {
  if (shape === 'text') return typeof value === 'string' ? value : undefined;
  if (shape === 'number') return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  if (shape === 'switch') return typeof value === 'boolean' ? value : undefined;
  if (shape === 'anything') return value;
  if (Array.isArray(shape)) {
    const all = Array.isArray(value) ? value.map(one => fitted(shape[0], one)) : [undefined];
    return all.includes(undefined) ? undefined : all;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const parts: Record<string, unknown> = { ...value };
  for (const [part, one] of Object.entries(shape)) {
    const optional = part.endsWith('?'), name = optional ? part.slice(0, -1) : part;
    if (optional && (parts[name] === undefined || parts[name] === null)) delete parts[name];
    else if ((parts[name] = fitted(one, parts[name])) === undefined) return undefined;
  }
  return parts;
}

/** Why `ask` was refused, in these words only: what the AI's program said stays on the computer it runs on. */
export const REFUSED = {
  none: 'There is no AI to ask.',
  failed: 'The AI failed to answer.',
  empty: 'The AI answered nothing.',
  unfit: 'The AI did not answer as asked.',
  late: 'The AI did not answer in time.',
  unread: 'The AI cannot read the record here.',
  cut: 'Cut off.',
} as const;

export type Refusal = typeof REFUSED[keyof typeof REFUSED];

export const isRefusal = (why: string): why is Refusal => (Object.values(REFUSED) as string[]).includes(why);

/** A question to the AI that runs the lens. With `reads`, the AI answers it as a run with the record tools (`RECORD_TOOLS`
 *  of the lens SDK): it looks up in the scene's record what it needs, read-only, before it answers. */
export type Ask = <const S extends Shape>(question: { prompt: string; answer: S; reads?: true }) => Promise<Answer<S>>;

/** What another lens made of a scene, of one kind: which lens, the model it asked, and what it made. */
export interface Use<S extends Shown> { lens: string; title: string; model?: string; made: NonNullable<Shows[S]> }

/** Of each kind a lens uses, what the others made of it, the first made first. */
export type Uses = { [S in Shown]?: Use<S>[] };

/** `compacted`: by line, the jacklings whose minds summarised their conversation after it. What the scene cost is not a lens's to read. */
export type LensScene = Pick<Bundle, 'about' | 'jacklings' | 'record' | 'looks' | 'stage'> & { compacted: Record<number, number[]>; uses: Uses };

/** A scene a lens is run on. */
export type Finished = Pick<Bundle, Exclude<keyof LensScene, 'compacted' | 'uses'> | 'usage' | 'layers'>;

export interface Making {
  scene: LensScene;
  ask: Ask;
  /** What the person wants the lens to focus on ("who betrayed whom"), when they said it: put it in the AI's prompt. */
  focus?: string;
  /** `done`: from 0 to 1. */
  progress(done: number, doing?: string): void;
}

export type LensMade = Shows & { data?: unknown };

/** The kinds a lens uses of what other lenses made, and the kinds it makes: none of both. */
export interface LensKinds { uses: Shown[]; makes: Shown[] }

export interface LensDefinition extends CardText, Partial<Pick<LensKinds, 'uses'>>, Pick<LensKinds, 'makes'> {
  make(making: Making): LensMade | Promise<LensMade>;
}

/** Of what a lens gave, the kinds it says it makes: those it does not are not kept. */
export const keptOf = ({ makes }: Pick<LensKinds, 'makes'>, given: unknown): Partial<Record<Shown, unknown>> =>
  Object.fromEntries(makes.map(kind => [kind, (given as Record<string, unknown> | undefined)?.[kind]]));

const kindsIn = (value: unknown): value is Shown[] => Array.isArray(value) && value.every(isShown) && new Set(value).size === value.length;

/** Why these cannot be what a lens uses and makes, in a sentence; null if they can. */
export function lensProblem({ uses, makes }: { uses?: unknown; makes?: unknown }): string | null {
  if (!kindsIn(makes) || !makes.length) return 'A lens says what it makes: one or more kinds of what a layer shows.';
  if (!kindsIn(uses)) return 'What a lens uses are kinds of what a layer shows, each once.';
  const both = uses.find(kind => makes.includes(kind));
  return both ? `A lens does not use what it makes itself: ${both}.` : null;
}

/** What of a scene a lens is given: the scene, and of each kind it uses what the other lenses made of this record. */
export function forLens({ about, jacklings, record, looks, stage, usage, layers }: Finished, { id, uses }: { id: string } & Pick<LensKinds, 'uses'>): LensScene {
  const ofThis = byMade(layers).filter(layer => layer.lens !== id && ofRecord(recordHash(record))(layer));
  const given: Uses = Object.fromEntries(uses.map(kind => [kind, ofThis.flatMap(({ lens, title, made, shows }) => (shows[kind] === undefined ? [] : [{ lens, title, ...made.model && { model: made.model }, made: shows[kind] }]))]));
  return { about, jacklings, record, looks, stage, compacted: Object.fromEntries(compactionsOf(usage)), uses: given };
}

type Ordered = { id: string } & LensKinds;

/** Whether `one` makes what `other` uses. */
const feeds = (one: Ordered, other: Ordered): boolean => one !== other && one.makes.some(kind => other.uses.includes(kind));

/** Lenses in the order they run, every maker of a kind before every lens that uses it, and those of a circle, which
 *  have no such order, after the rest as given. */
function sorted<L extends Ordered>(lenses: readonly L[]): { order: L[]; circle: L[] } {
  const order: L[] = [], left = [...lenses];
  for (let next = 0; next >= 0;) {
    next = left.findIndex(lens => !left.some(other => feeds(other, lens)));
    if (next >= 0) order.push(...left.splice(next, 1));
  }
  return { order, circle: left };
}

export const inOrder = <L extends Ordered>(lenses: readonly L[]): L[] => {
  const { order, circle } = sorted(lenses);
  return [...order, ...circle];
};

/** Why these lenses cannot run together, in a sentence: some use what the others make, round in a circle; null if they can. */
export function circleProblem(lenses: readonly Ordered[]): string | null {
  const { circle: left } = sorted(lenses);
  const reaches = (from: Ordered, to: Ordered, seen = new Set<Ordered>()): boolean =>
    left.some(next => feeds(from, next) && (next === to || (!seen.has(next) && seen.add(next) && reaches(next, to, seen))));
  const circle = left.filter(lens => reaches(lens, lens));
  return circle.length ? `These lenses use what each other makes, round in a circle: ${circle.map(lens => lens.id).join(', ')}.` : null;
}
