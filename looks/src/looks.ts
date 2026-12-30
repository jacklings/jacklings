// The looks of a stage, as looks.json holds them: by what a thing is, then by its kind; how acts and
// effects are shown; and the shapes they wear. All of it is data. A what without a look is not drawn.

import { hasKinds, type Act, type Effect, type Kinded, type Line, type ThingState, type What } from '@jacklings/record';
import type { Shape, When } from './shape.ts';

/** A lucide.dev icon or one of Jacklings' own by its name, or a drawing of one's own: the data of an SVG path, 24 by 24. */
export type Icon = string | { path: string };

export const CLOCK_FORMATS = ['h:m:s', 'h:m', 'm:s'] as const;
export type ClockFormat = typeof CLOCK_FORMATS[number];

/** A fact drawn as a bar, full at `most`. */
export interface Bar { fact: string; most: number; icon: Icon }

/** Another look while `when` holds. Of those that hold, a later one counts over an earlier. */
export interface State { when: When; colour?: string; shape?: string; opacity?: number; lying?: boolean }

/** How a thing of a kind is drawn. `figure`: as the jackling whose number is in this fact, with the scene's look of it. `lying`: on its side.
 * Facts drawn: `bars`; `writing`, a text; `ring`, a ring on the ground as wide as the fact; `sits`, of a jackling's figure: it sits, as many levels above its place as the fact, while it has one. `clock`: the time a phase has left, on the parts that `shows: 'clock'`: on their front and back, and on the other two sides where those are at least as wide as high. */
export interface Look {
  colour?: string;
  shape?: string;
  figure?: string;
  /** 0 to 1. */
  opacity?: number;
  lying?: boolean;
  states?: State[];
  bars?: Bar[];
  writing?: string;
  ring?: string;
  sits?: string;
  clock?: { phase: string; format: ClockFormat };
}

/** `surface: 'water'`: one flat surface, with splashes. */
export interface BlockLook extends Look { surface?: 'water' }

/** A fact of the stage, a text or a number, that whoever watches has in sight all along, under a short label. */
export interface Pinned { fact: string; label: string }

/** Each names the fact of the stage it is drawn from. `light`: 0 night to 1 full day. `sky`: a colour. `sea`: how many levels it rose. `weather`: the name of an effect,
 *  what of it falls falling for as long as the fact says so. `pinned` stands over the scene, whatever the camera shows. */
export interface StageLook { light?: string; sea?: string; sky?: string; weather?: string; pinned?: Pinned[] }

export const MOVES = ['jump', 'push', 'throw', 'eat'] as const;
export type Move = typeof MOVES[number];

/** How a tool call is shown. `holds`: a shape it uses. `words`: the argument with spoken words. */
/** How loud an act's `words` are, if not as loud as talk usually is. */
export const LOUDNESSES = ['whisper', 'shout'] as const;
export type Loudness = typeof LOUDNESSES[number];

export interface ActLook { icon?: Icon; moves?: Move; holds?: string; words?: string; loudness?: Loudness }

/** What an effect shows: where it is `at`, else where its `thing` is; for as long as it lasts (`over`), else for a moment. */
export type Show =
  /** Pieces fly apart. `size`: times the usual. */
  | { shows: 'bursts'; size?: number; colour?: string }
  /** A line from its `thing` to where it is `at`. */
  | { shows: 'links'; colour?: string }
  /** Its `text` rises over the place. */
  | { shows: 'rises' }
  /** Its `text`, large, over the whole stage. */
  | { shows: 'announces' }
  /** The whole stage shakes, `by` this far at its most. */
  | { shows: 'shakes'; by: number }
  /** A short burst of rain, snow, ash over the whole stage, `many` at a time, `speed` a second. */
  | { shows: 'falls'; colour: string; many: number; speed: number };

export interface EffectLook { shows: Show[] }

/** What moves the story, as the stage says: acts by their verb, effects by their name. */
export interface Highlights { acts: string[]; effects: string[] }

/** Where the looks of each what of many kinds are, by kind. */
export const SECTIONS = { block: 'blocks', item: 'items', growth: 'growths', creature: 'creatures' } as const satisfies Record<Kinded, keyof Looks>;
/** Where the one look is of the whats that have one for all: a host looks as a jackling does. */
const ONE_LOOK = { jackling: 'jackling', host: 'jackling', mark: 'mark' } as const satisfies Partial<Record<Exclude<What, Kinded>, keyof Looks>>;

export interface Looks {
  shapes: Record<string, Shape>;
  stage: StageLook;
  blocks: Record<string, BlockLook>;
  items: Record<string, Look>;
  growths: Record<string, Look>;
  creatures: Record<string, Look>;
  jackling: Look;
  mark: Look;
  acts: Record<string, ActLook>;
  effects: Record<string, EffectLook>;
  highlights: Highlights;
}

export const NO_LOOKS: Looks = { shapes: {}, stage: {}, blocks: {}, items: {}, growths: {}, creatures: {}, jackling: {}, mark: {}, acts: {}, effects: {}, highlights: { acts: [], effects: [] } };

const own = <Value>(table: Record<string, Value>, key: string | undefined): Value | undefined => (key !== undefined && Object.hasOwn(table, key) ? table[key] : undefined);

/** How a thing is drawn as its kind, before its states; undefined: it is not drawn. */
export function lookOf(looks: Looks, thing: Pick<ThingState, 'what' | 'kind'>): Look | undefined {
  if (hasKinds(thing.what)) return own<Look>(looks[SECTIONS[thing.what]], thing.kind);
  return Object.hasOwn(ONE_LOOK, thing.what) ? looks[ONE_LOOK[thing.what as keyof typeof ONE_LOOK]] : undefined;
}

/** Whether a When on a thing's facts holds; one on joints or neighbours is the player's to know. */
export function holds(when: When, thing: ThingState): boolean {
  if (!('is' in when)) return false;
  const fact = thing[when.is];
  if (fact === undefined || fact === null || fact === false) return false;
  return when.least === undefined || (typeof fact === 'number' && fact >= when.least);
}

export const actOf = (looks: Looks, line: Line): ActLook | undefined => (line.type === 'act' ? own(looks.acts, (line as Act).tool) : undefined);

export const effectOf = (looks: Looks, line: Line): EffectLook | undefined => (line.type === 'effect' ? own(looks.effects, (line as Effect).what) : undefined);

export const highlighted = (looks: Looks, line: Line): boolean =>
  (line.type === 'act' && looks.highlights.acts.includes(line.tool)) || (line.type === 'effect' && looks.highlights.effects.includes(line.what));
