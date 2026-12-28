// A stage or a lens, built: one file of its own, `.jackstage` or `.jacklens`, gzipped JSON like a scene's file.
// Its manifest is read from its own code by running it once.

import { gunzipped, gzipped, sha256 } from '@jacklings/scene';
import { checkedLooks, type Looks } from '@jacklings/looks';
import type { Held } from './hosted.ts';
import { API, usual, type Scenery, type VerbAbout } from './stage.ts';
import { isPackRef, isVersion, traitRefOf } from './jackpack.ts';
import { BUILT_IN_PACK, type PackRef, type TraitRef } from './trait.ts';
import { cardIn, cardProblem, textOf, withoutCard, type Card, type CardText } from './card.ts';
import type { StageData } from './wire.ts';
import { lensProblem, type LensKinds } from './lens.ts';

export type Kind = 'stage' | 'lens';
export interface KindAbout {
  /** Of its file. */
  extension: string;
  /** The file a folder of it is built from. */
  entry: string;
  /** The key that marks its file's JSON. */
  marker: string;
}
export const KINDS: Record<Kind, KindAbout> = {
  stage: { extension: '.jackstage', entry: 'stage.ts', marker: 'jackstage' },
  lens: { extension: '.jacklens', entry: 'lens.ts', marker: 'jacklens' },
};

/** What people read for a thing: in sentences one of it and many of it, capitalised to begin a title; many of it in a URL and a command. */
export interface Word { one: string; many: string; path: string }
/** Each thing that has words of its own. */
export type Named = Kind | 'scene' | 'jackpack';
/** What can be shared, each on a shelf of the library, in the library's order. */
export const SHELF_NAMES = ['stage', 'lens', 'jackpack'] as const satisfies readonly Exclude<Named, 'scene'>[];
export type Shelf = typeof SHELF_NAMES[number];
export const WORDS = {
  stage: { one: 'stage', many: 'stages', path: 'stages' },
  lens: { one: 'lens', many: 'lenses', path: 'lenses' },
  scene: { one: 'scene', many: 'scenes', path: 'scenes' },
  jackpack: { one: 'JackPack', many: 'JackPacks', path: 'jackpacks' },
} as const satisfies Record<Named, Word>;
export const KIND_NAMES = Object.keys(KINDS) as Kind[];
/** The kind a file is of, by its name. */
export const kindOfFile = (name: string): Kind | undefined => KIND_NAMES.find(kind => name.endsWith(KINDS[kind].extension));
const FILE = 3;
const MOST_BYTES = 50_000_000;
export const NOT_BUILT = 'This is no stage and no lens.';
/** The author of what is built from a folder of this computer: it leaves it only published, under the publisher's author. */
export const LOCAL = 'local';
/** Why this cannot be an author, the first part of an id, in a sentence; null if it can. */
export const authorProblem = (author: unknown): string | null =>
  typeof author === 'string' && /^[a-z0-9-]+$/.test(author) && author !== LOCAL ? null : `An author is called in small letters, digits and hyphens, and not "${LOCAL}".`;

/** What a stage is besides its card. */
export type StageAbout = Omit<StageData, keyof CardText> & { verbs: Record<string, VerbAbout> };

export interface Manifest {
  /** author/name. */
  id: string;
  /** 1, 2, 3 …: goes up with every time it is published. */
  version: number;
  api: number;
  sdk: string;
  /** Of a stage. */
  stage?: StageAbout;
  /** Of a lens: what it uses of what other lenses made, and what it makes. */
  lens?: LensKinds;
  /** The JackPacks it is built with: the packages it imports besides the SDK, by their npm names, with their versions. */
  packs: PackRef[];
  /** The traits it has with the usual settings: of a stage, those it picks and what they bring; a lens has none. Each is of one of its packs, of the SDK, or its own. */
  traits: TraitRef[];
}

export interface Built {
  manifest: Manifest;
  /** One JavaScript file: its code and all it is built with. */
  rules: string;
  /** Of its stage, with the usual settings. */
  looks: Looks | null;
  /** What its stage starts with, with the usual settings. */
  preview: Scenery | null;
  card: Card;
}

export const kindOf = (manifest: Pick<Manifest, 'stage'>): Kind => (manifest.stage ? 'stage' : 'lens');

/** `known`: what the builder knows of it, also the JackPacks it is built with. Its card's text as its code says it: the
 * builder adds the files beside it. */
export function manifestOf(held: Held, known: Pick<Manifest, 'id' | 'version' | 'sdk' | 'packs'>): { manifest: Manifest; looks: Looks | null; card: CardText } {
  const { described, stage } = held, { traits } = described, said = described.stage ?? described.lens;
  const wrong = said ? cardProblem(said) : null;
  if (wrong) throw new Error(wrong);
  const card = textOf(said!);
  if (!stage || !described.stage) {
    const { uses = [], makes } = described.lens!, problem = lensProblem({ uses, makes });
    if (problem) throw new Error(problem);
    return { manifest: { ...known, api: API, lens: { uses, makes }, traits }, looks: null, card };
  }
  const own = withoutCard(described.stage), chosen = usual(stage.settings);
  return { manifest: { ...known, api: API, stage: { ...own, verbs: stage.verbs(chosen) }, traits }, looks: stage.looks(chosen), card };
}

export const holdsNothing = ({ described }: Pick<Held, 'described'>): boolean => !described.stage && !described.lens;

export const buildOf = (built: Pick<Built, 'rules'>): string => sha256(built.rules);

const sameData = (one: unknown, other: unknown): boolean => {
  if (one === other) return true;
  if (!one || !other || typeof one !== 'object' || typeof other !== 'object' || Array.isArray(one) !== Array.isArray(other)) return false;
  const keys = Object.keys(one);
  return keys.length === Object.keys(other).length && keys.every(key => Object.hasOwn(other, key) && sameData((one as Record<string, unknown>)[key], (other as Record<string, unknown>)[key]));
};

/** Whether two built things are the same apart from their version: rules, manifest, looks, start and card. */
export function sameButVersion(one: Built, other: Built): boolean {
  const unversioned = ({ manifest: { version: _, ...manifest }, ...rest }: Built) => ({ ...rest, manifest });
  return sameData(unversioned(one), unversioned(other));
}

/** What is built: its entry, a stage's or a lens's module, or a JackPack by its name; and `imported`, the other modules it imports by a name, each with its package, so that it can tell whose each trait is. */
export const entrySource = (entry: string, imported: readonly [path: string, pack: string][] = []): string =>
  [`import * as held from ${JSON.stringify(entry)};`, ...imported.map(([path], at) => `import * as imported${at} from ${JSON.stringify(path)};`),
   `import { start } from '@jacklings/host/guest';`, `start(held, [${imported.map(([, pack], at) => `[${JSON.stringify(pack)}, imported${at}]`).join(', ')}]);`, ''].join('\n');

/** As its own file. */
export const toFile = (built: Built): Promise<Blob> => gzipped([JSON.stringify({ [KINDS[kindOf(built.manifest)].marker]: FILE, ...built })]);

/** Throws if it is no stage and no lens, of an interface this host does not keep to, or too big. */
export async function fromFile(file: Blob, most = MOST_BYTES): Promise<Built> {
  let read: Record<string, unknown> | undefined;
  try {
    await gunzipped(file, most, most, text => { read ??= JSON.parse(text) as Record<string, unknown>; });
  } catch (error) {
    throw new Error(error instanceof RangeError ? 'This file is too big.' : NOT_BUILT);
  }
  const built = Object.fromEntries(Object.entries(read ?? {}).filter(([key]) => !KIND_NAMES.some(kind => KINDS[kind].marker === key)));
  const manifest = built.manifest as Partial<Manifest> | undefined;
  if (!manifest || typeof manifest !== 'object' || typeof manifest.id !== 'string') throw new Error(NOT_BUILT);
  if (manifest.api !== API) throw new Error(`A ${WORDS[kindOf(manifest)].one} for host interface ${String(manifest.api)}: this one is ${API}.`);
  if (!isVersion(manifest.version) || !Array.isArray(manifest.packs) || !manifest.packs.every(isPackRef) || !Array.isArray(manifest.traits) || typeof built.rules !== 'string') throw new Error(NOT_BUILT);
  const packs = [...manifest.packs.map(pack => pack.name), BUILT_IN_PACK], ofKnown = (ref: TraitRef | null) => ref && (ref.pack === undefined || packs.includes(ref.pack));
  if (!manifest.traits.map(traitRefOf).every(ofKnown)) throw new Error(NOT_BUILT);
  if (!KIND_NAMES.every(kind => (read![KINDS[kind].marker] === FILE) === (kind === kindOf(manifest)))) throw new Error(NOT_BUILT);
  if (kindOf(manifest) === 'lens' && lensProblem(manifest.lens ?? {})) throw new Error(NOT_BUILT);
  let card: Card;
  try { card = cardIn(built.card); } catch { throw new Error(NOT_BUILT); }
  return { manifest: manifest as Manifest, rules: built.rules,
           looks: built.looks ? checkedLooks(built.looks).looks : null, preview: built.preview && typeof built.preview === 'object' && Array.isArray((built.preview as Scenery).blocks) ? built.preview as Scenery : null,
           card };
}
