// A `.jackpack` file: a JackPack, one npm package that exports traits, as `npm pack` makes it, a gzipped tar. Its package.json
// gives its card (its name or "jacklings": { "title" }, its description, its license, "jacklings": { "points", "alpha" }, the cover.jpg and the licence's text beside it)
// and lists its traits under "jacklings": { "traits" }; that is read here without running any of it. Its version is one
// number, which only npm sees as `<n>.0.0`; its author writes none, and unpublished it is 1.

import { COVER, gunzippedBytes } from '@jacklings/scene';
import { cardOf, LICENSE, licenseFile, type Beside, type Card } from './card.ts';
import { TRAIT_KINDS, traitKey, type PackRef, type TraitAbout, type TraitRef } from './trait.ts';

export const JACKPACK_EXTENSION = '.jackpack';
/** The most a `.jackpack` holds, unpacked, and so also packed. */
export const JACKPACK_BYTES = 50_000_000;
const BLOCK = 512;
/** The type of a plain file in a tar. */
const PLAIN = '0'.charCodeAt(0);
/** What npm puts before the path of each file. */
const IN = 'package/', MANIFEST = 'package.json';
/** Where in a package.json its traits are listed. */
export const LISTED = ['jacklings', 'traits'] as const;

/** Where a package.json names the JackPacks among what it needs, a project's and a JackPack's alike: these come from the
 * platform, every other package from npm, whatever it is called. */
export const NAMED = ['jacklings', 'jackpacks'] as const;

const heldAt = (about: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((held, key) => (held && typeof held === 'object' && !Array.isArray(held) ? (held as Record<string, unknown>)[key] : undefined), about);

/** What a package.json holds where traits are listed: a list, in a JackPack. */
export const listedIn = (about: unknown): unknown => heldAt(about, LISTED);
/** The JackPacks a package.json names; null where it does not say. Throws if it names something else. */
export function namedIn(about: unknown): string[] | null {
  const named = heldAt(about, NAMED);
  if (named === undefined) return null;
  if (!Array.isArray(named) || !named.every(isAuthorsPack)) throw new Error(`A package.json names its JackPacks under "${NAMED[0]}": { "${NAMED[1]}": ["@author/name"] }.`);
  return named;
}
export const NO_JACKPACK = 'This is no JackPack.';
export const HAS_BIN = 'A JackPack holds stage code only: this one brings a command (a "bin").';
/** npm's rule for a package's name. */
const NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
const NAME_LENGTH = 214;
export const isPackName = (name: unknown): name is string => typeof name === 'string' && name.length <= NAME_LENGTH && NAME.test(name);

/** Whether it is a JackPack's name on the platform: `@author/name`. */
export const isAuthorsPack = (name: unknown): name is string => isPackName(name) && name.startsWith('@');

/** A version: 1, 2, 3 … */
export const isVersion = (version: unknown): version is number => Number.isInteger(version) && (version as number) >= 1;
/** As people read it: v1, v2, v3 … */
export const versionSaid = (version: number): string => `v${version}`;
/** As npm has it inside the package. */
export const npmVersion = (version: number): string => `${version}.0.0`;
/** The version of a package.json: `<n>.0.0` is n, none is 1 (one unpublished); null for another. */
export function versionIn(npm: unknown): number | null {
  if (npm === undefined) return 1;
  const [, number] = typeof npm === 'string' ? /^([1-9]\d*)\.0\.0$/.exec(npm) ?? [] : [];
  return number ? Number(number) : null;
}

export interface JackPack {
  /** Its npm name. */
  name: string;
  version: number;
  card: Card;
  traits: TraitAbout[];
  /** The JackPacks it needs, by name, if any. */
  jackpacks?: string[];
}

/** What a JackPack's file holds, and what its package.json says: what the packer writes (jacklings/pack), nothing else. So
 * it brings no command, no script, no package inside it, and no text an AI tool would take for instructions. */
const HELD = new RegExp(`^(?:package\\.json|${LICENSE}|${COVER.replace('.', '\\.')}|dist/(?:[\\w@$+-][\\w.@$+-]*/)*[\\w@$+-][\\w.@$+-]*\\.(?:js|json|d\\.ts))$`);
const NOT_HELD = /^dist\/(?:.*\/)?(?:node_modules\/|package\.json$)/i;
const SAYS = ['name', 'version', 'description', 'license', 'type', 'exports', 'sideEffects', 'dependencies', 'peerDependencies', LISTED[0]];

/** Said of a file somebody made or changed without the packer: npm could read it otherwise than we do. */
const notPacked = (why: string): Error => new Error(`This JackPack is not as \`jacklings pack\` makes one: ${why}. Its author packs it again.`);

/** Each file in a tar, by its path. Only what every reader of a tar reads alike is one: plain files with plain headers,
 * each path once, and nothing after them. */
function filesIn(tar: Uint8Array): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>(), paths = new Set<string>();
  const field = (at: number, length: number) => /^([^\0]*)\0*$/.exec(String.fromCharCode(...tar.subarray(at, at + length)))?.[1];
  for (let at = 0; ; ) {
    if (at + BLOCK > tar.length) throw new Error(NO_JACKPACK);
    if (!tar[at]) {
      if (at === 0) throw new Error(NO_JACKPACK);
      if (tar.length - at < 2 * BLOCK || tar.length % BLOCK || tar.subarray(at).some(byte => byte)) throw notPacked('something follows its files');
      return files;
    }
    const header = tar.subarray(at, at + BLOCK), name = field(at, 100), prefix = field(at + 345, 130), size = /^([0-7]{6,11})[ \0]+$/.exec(String.fromCharCode(...header.subarray(124, 136)))?.[1];
    const sum = header.reduce((total, byte, place) => total + (place >= 148 && place < 156 ? 32 : byte), 0), stated = /^ *([0-7]+)[ \0]*$/.exec(String.fromCharCode(...header.subarray(148, 156)))?.[1];
    if (stated === undefined || Number.parseInt(stated, 8) !== sum) throw new Error(NO_JACKPACK);
    const path = prefix ? `${prefix}/${name}` : name;
    if (String.fromCharCode(...header.subarray(257, 265)) !== 'ustar\x0000' || header[156] !== PLAIN || field(at + 157, 100) !== '' || field(at + 475, 37) !== '' || name === undefined || prefix === undefined || size === undefined)
      throw notPacked(`it holds what is no plain file${path ? ` (${JSON.stringify(path)})` : ''}`);
    if (!path!.startsWith(IN)) throw notPacked(`it holds ${JSON.stringify(path)}`);
    const own = path!.slice(IN.length), length = Number.parseInt(size, 8), from = at + BLOCK;
    if (!HELD.test(own) || NOT_HELD.test(own)) throw notPacked(`it holds ${JSON.stringify(own)}`);
    if (paths.has(own.toLowerCase())) throw notPacked(`it holds ${JSON.stringify(own)} twice`);
    if (from + length > tar.length) throw new Error(NO_JACKPACK);
    paths.add(own.toLowerCase());
    files.set(own, tar.subarray(from, from + length));
    at = from + Math.ceil(length / BLOCK) * BLOCK;
  }
}

/** The files of a `.jackpack`, each by its path in the package. Throws if it is none, or holds what the packer does not
 * put there: a RangeError if it is bigger than a JackPack may be. */
export async function packageFiles(file: Blob): Promise<Map<string, Uint8Array>> {
  const files = filesIn(new Uint8Array(await new Response(gunzippedBytes(file, JACKPACK_BYTES)).arrayBuffer())), about = fields(jsonOf(files.get(MANIFEST)));
  if (about.bin !== undefined) throw new Error(HAS_BIN);
  const more = Object.keys(about).find(key => !SAYS.includes(key));
  if (more !== undefined) throw notPacked(`its package.json says ${JSON.stringify(more)}`);
  return files;
}

const jsonOf = (bytes: Uint8Array | undefined): unknown => {
  try {
    return bytes && JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
};

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const fields = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {});
const isKind = (kind: unknown): kind is TraitRef['kind'] => (TRAIT_KINDS as readonly unknown[]).includes(kind);

/** A trait as a manifest or a JackPack lists it. Null if it is none. */
export function traitRefOf(raw: unknown): TraitRef | null {
  const { kind, name, about, pack } = fields(raw);
  return isKind(kind) && isText(name) && isText(about) && (pack === undefined || isPackName(pack)) ? { kind, name, about, ...pack !== undefined && { pack } } : null;
}

export const isPackRef = (raw: unknown): raw is PackRef => {
  const { name, version } = fields(raw);
  return isPackName(name) && isVersion(version);
};

/** A JackPack lists its own traits: none of another package. */
function traitAbout(raw: unknown): TraitAbout {
  const ref = traitRefOf(raw);
  if (!ref || ref.pack !== undefined) throw new Error(NO_JACKPACK);
  return ref;
}

/** What the package.json of a `.jackpack` holds; undefined if it has none that is JSON. Throws as `packageFiles` does. */
export const packageJsonOf = async (file: Blob): Promise<unknown> => jsonOf((await packageFiles(file)).get(MANIFEST));

/** What a `.jackpack` holds, by its package.json and the files beside it. Throws if it is none, brings a command, or is too big. */
export async function jackpackOf(file: Blob): Promise<JackPack> {
  const files = await packageFiles(file).catch((error: unknown) => {
    throw error instanceof RangeError ? new Error('This file is too big.') : error instanceof TypeError ? new Error(NO_JACKPACK) : error;
  });
  const about = jsonOf(files.get(MANIFEST));
  if (about === undefined) throw new Error(NO_JACKPACK);
  return packedJackPackIn(about, file => files.get(file) ?? null);
}

/** Whether two `.jackpack` files hold the same apart from their version: every file, and the package.json but for it. */
export async function sameJackPackButVersion(one: Blob, other: Blob): Promise<boolean> {
  const [mine, theirs] = await Promise.all([one, other].map(packageFiles)), unversioned = (bytes: Uint8Array | undefined) => {
    const { version: _, ...about } = fields(jsonOf(bytes));
    return JSON.stringify(about);
  };
  return mine!.size === theirs!.size && [...mine!].every(([path, bytes]) => {
    const others = theirs!.get(path);
    return others !== undefined && (path === MANIFEST ? unversioned(bytes) === unversioned(others) : bytes.length === others.length && bytes.every((byte, at) => byte === others[at]));
  });
}

/** What a JackPack may depend on, and need beside it: packages of the npm registry, by a version range or a tag. Not
 * by a URL, a path, git, a workspace or another name (`npm:`): those would bring what nobody reviewed. */
const fromRegistry = (wanted: unknown): boolean => typeof wanted === 'string' && !/[:/\\]/.test(wanted) && !wanted.startsWith('.');

/** Where a package.json gives a JackPack's title, points and alpha: beside its traits. */
const CARD = LISTED[0];

/** The licence a package.json states: npm's "UNLICENSED" is none, all rights reserved. */
const licenseIn = ({ license }: Record<string, unknown>): unknown => (license === 'UNLICENSED' ? undefined : license);

/** What a JackPack packed or installed says it is, as `jackpackIn` reads it. One packed before a licence had to bring its
 * text states none. */
export function packedJackPackIn(raw: unknown, beside: Beside): JackPack {
  const { license: _, ...about } = fields(raw), license = licenseIn(fields(raw));
  const states = typeof license === 'string' && licenseFile(license), text = states && beside(states);
  return jackpackIn(text ? { ...about, license } : about, file => (file === LICENSE && !text ? null : beside(file)));
}

/** What a JackPack's package.json says it is, with its cover and the text of its licence from the files beside it. Throws if it is none, brings a
 * command, or depends on a package other than by its version on the npm registry. */
export function jackpackIn(raw: unknown, beside: Beside): JackPack {
  const about = fields(raw), { name, description } = about, version = versionIn(about.version), own = fields(about[CARD]);
  if (!isPackName(name) || version === null) throw new Error(NO_JACKPACK);
  if (about.bin !== undefined) throw new Error(HAS_BIN);
  for (const section of ['dependencies', 'peerDependencies'] as const) {
    const [other, wanted] = Object.entries(fields(about[section])).find(([, wanted]) => !fromRegistry(wanted)) ?? [];
    if (other !== undefined) throw new Error(`A JackPack depends only on packages of the npm registry, by their version: ${name} wants ${other} as ${JSON.stringify(wanted)}.`);
  }
  let card: Card;
  try {
    card = cardOf({ title: own.title ?? name, about: description, points: own.points, alpha: own.alpha, license: licenseIn(about) }, beside);
  } catch (error) {
    throw new Error(`${name}: ${(error as Error).message} (its title, points and alpha in its package.json under "${CARD}", its about its "description", its licence its "license", its cover ${COVER} beside it).`);
  }
  const listed = listedIn(about);
  if (!Array.isArray(listed) || !listed.length) throw new Error(NO_JACKPACK);
  const traits = listed.map(traitAbout), keys = traits.map(traitKey), twice = traits.find((one, at) => keys.indexOf(traitKey(one)) !== at);
  if (twice) throw new Error(`This JackPack lists the ${twice.kind} "${twice.name}" twice.`);
  const jackpacks = namedIn(about) ?? [], needed = { ...fields(about.dependencies), ...fields(about.peerDependencies) }, unneeded = jackpacks.find(one => !Object.hasOwn(needed, one));
  if (unneeded) throw new Error(`${name} names the JackPack ${unneeded}, but does not depend on it.`);
  return { name, version, card, traits, ...jackpacks.length && { jackpacks } };
}
