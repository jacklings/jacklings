// A scene as a file holds it: what it is about, its jacklings, how its stage shows things, its record,
// its layers, and beside the record what its jacklings' AIs used. Changing what something means is
// a new format: raise FORMAT and add its step in upgrade.ts; files of a format to come are refused.

import type { Icon, Looks } from '@jacklings/looks';
import type { EndedBy, Line } from '@jacklings/record';
import type { Layer } from './layer.ts';
import type { MindUsage } from './usage.ts';
import type { JacklingLook } from './look.ts';

export const FORMAT = 25;

/** What the record does not say of a mind of the scene: what it was told is in the record. A jackling plays an actor, by the name the actor
 *  gave it or one drawn for it; a host is an AI one of the stage's settings gave, outside the world, with no body: its `name` is that setting's title. */
export type Member = {
  /** The `who` of its lines; of a jackling, also the `id` of its thing. */
  number: number;
  name: string;
  model: string;
  look: JacklingLook;
} & ({
  /** What it plays: its place among the start line's actors, from 0. */
  actor: number;
  role: string;
} | {
  /** The setting of the stage it came from. */
  setting: string;
});

/** Every mind of a scene is one of its members: a number it does not have is no mind of it. */
export function memberOf(jacklings: readonly Member[], number: number): Member {
  const found = jacklings.find(member => member.number === number);
  if (!found) throw new Error(`This scene has no jackling ${number}.`);
  return found;
}


export const NO_SCENE = 'This is no scene.';


export interface Ended { why: string; by: EndedBy }

/** A scene is recorded through all its phases, its lenses run, and it is done. */
export const STATES = ['recording', 'lenses', 'done'] as const;
export type SceneState = typeof STATES[number];
export const isState = (state: unknown): state is SceneState => (STATES as readonly unknown[]).includes(state);
/** The record still grows. */
export const isLive = (state: SceneState): boolean => state === 'recording';

/** Which stage or lens file, exactly: `build` is the hash of its rules. */
export interface Edition { id: string; version: number; build: string }

/** What the record does not say of a scene: its stage, params, phases, start and length are in the record. */
export interface About {
  id: string;
  /** The stage file it was recorded with. */
  stage?: Edition;
  /** Set by hand, over what its layers say. */
  title?: string;
  teaser?: string;
  state: SceneState;
  ended: Ended | null;
}

/** What a scene carries of its stage, for people and the AIs of lenses alike: of its card the title, the paragraph
 * `about`, the one line `teaser` and what to watch for (`watch`), where it says that, never its points, which are for people only; how its world works (`rules`), when a scene ends by itself
 * (`ends`), who wins, where someone does (`wins`); its settings and roles. */
export interface StageShown {
  card: { title: string; about: string; teaser: string; watch?: string };
  rules: string[];
  ends: string;
  wins?: string;
  settings: Record<string, { title: string; usual: unknown }>;
  roles: Record<string, { title: string; icon?: Icon }>;
}

/** A card's teaser: one short line, of at most this many words. */
export const TEASER = { words: 10 } as const;
/** What to watch for on a stage: at most this many characters. */
export const WATCH = { characters: 300 } as const;

export const EMPTY_STAGE: StageShown = { card: { title: '', about: '', teaser: '' }, rules: [], ends: '', settings: {}, roles: {} };

export interface Bundle {
  format: typeof FORMAT;
  about: About;
  /** In the order they first woke. */
  jacklings: Member[];
  stage: StageShown;
  looks: Looks;
  record: Line[];
  layers: Layer[];
  /** What each jackling's mind used, by the jackling's number. */
  usage: Record<number, MindUsage>;
  /** A JPEG as a data URL. */
  cover: string | null;
}
