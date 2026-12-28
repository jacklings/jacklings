// A JackPack as an npm package: its traits listed in its package.json under "jacklings": { "traits" }, written by
// describing it and by packing it; and packed as a `.jackpack` of a version, with what its users need of it.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { COVER } from '@jacklings/scene';
import { npm, writeWhole } from '@jacklings/engine';
import { isAuthorsPack, isVersion, JACKPACK_EXTENSION, NAMED, namedIn, jackpackIn, jackpackOf, LICENSE, licenseFile, LISTED, listedIn, npmVersion, versionSaid, type JackPack, type TraitAbout } from '@jacklings/host';
import { besideIn, traitsOf } from './build.ts';
import { compiled } from './compiled.ts';
import { isOwnFolder, projectOf, writtenIn } from './folders.ts';
import { withValue } from './json.ts';

/** The JackPacks among what the JackPack in this folder needs: those it names already, those its project names, and those
 * written in its project. */
function neededJackPacks(folder: string, about: Record<string, unknown>): string[] {
  const known = new Set(namedIn(about));
  let project: string | undefined;
  try { project = projectOf(dirname(folder)); } catch { /* A folder of its own, in no project. */ }
  if (project) {
    for (const name of namedIn(JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))) ?? []) known.add(name);
    for (const { id } of writtenIn(project).found) known.add(id);
  }
  return Object.keys({ ...about.dependencies as object, ...about.peerDependencies as object }).filter(name => isAuthorsPack(name) && known.has(name)).sort();
}

/** The JackPack in this folder, as it is built: its traits asked of its code, not read from its list. `from`: filled with
 * the folders of the packages it is built from besides its own. Throws for one that is none. */
async function builtJackPack(folder: string, from?: Set<string>): Promise<JackPack> {
  const about = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name: string } & Record<string, unknown>;
  const traits = await traitsOf(folder, from);
  if (!traits.length) throw new Error(`${about.name} exports no trait: none made with trait.verb(), trait.thing() and the like.`);
  return jackpackIn({ ...about, [LISTED[0]]: { ...about[LISTED[0]] as object, [LISTED[1]]: traits, [NAMED[1]]: neededJackPacks(folder, about) } }, besideIn(folder));
}

/** The JackPack in this folder as `builtJackPack` builds it, once its package.json lists its traits: one that does not
 * yet is told to run `jacklings describe`. */
export async function jackpackAt(folder: string, from?: Set<string>): Promise<JackPack> {
  const about = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name?: unknown };
  if (!Array.isArray(listedIn(about))) throw new Error(`${String(about.name)} lists no traits: \`jacklings describe\` in ${folder} lists them in its package.json, under "${LISTED[0]}": { "${LISTED[1]}" }.`);
  return builtJackPack(folder, from);
}

/** Lists the traits of the JackPack in this folder in its package.json, as they are built, whether it listed them before
 * or not, and names the JackPacks it needs, if any: only that changes in the file. A folder with a package.json and no stage or lens is a JackPack here by being
 * asked: describe is what makes the list that marks one. */
export async function described(folder: string): Promise<JackPack> {
  const manifest = join(folder, 'package.json');
  if (!existsSync(manifest)) throw new Error(`${folder} has no package.json: a JackPack is an npm package.`);
  if (isOwnFolder(folder)) throw new Error(`${folder} holds a stage or a lens: describe lists the traits of a JackPack.`);
  const before = readFileSync(manifest, 'utf8'), held = await builtJackPack(folder), listed = withValue(before, [...LISTED], held.traits);
  const after = held.jackpacks || namedIn(JSON.parse(before)) ? withValue(listed, [...NAMED], held.jackpacks ?? []) : listed;
  if (after !== before) writeWhole(manifest, after);
  return held;
}

/** Said of a JackPack given another author: its scope is its author's. */
export const OWN_NAME = 'A JackPack keeps its own name, that of its package.json: an author is given only to a stage or a lens.';

/** What a JackPack of this name and version is shared as: `mia-fences-v2.jackpack`. */
export const jackpackFile = (name: string, version: number): string => `${name.replace(/^@/, '').replace('/', '-')}-${versionSaid(version)}${JACKPACK_EXTENSION}`;

type About = Record<string, unknown>;

/** The files a JackPack's `exports` name, by the path a stage imports each by: `{ ".": "index.ts" }` of `"./index.ts"`. */
function entriesOf({ name, exports }: About): [path: string, file: string][] {
  const named = Object.entries(typeof exports === 'string' ? { '.': exports } : exports ?? {}), files = named.map(([path, file]) => [path, typeof file === 'string' ? SOURCE.exec(file)?.[1] : undefined] as const);
  if (!files.length || !files.every((one): one is [string, string] => /^\.(\/[\w./-]+)?$/.test(one[0]) && one[1] !== undefined && !one[1].split('/').includes('..')))
    throw new Error(`${String(name)}: its "exports" in its package.json name what it is written in, "./index.ts", or one such file for each path a stage imports: it is built from them.`);
  return files;
}
const SOURCE = /^\.\/([\w./-]+\.[jt]s)$/;

/** The folder the built code is in, in the package. */
const BUILT = 'dist';
const inBuilt = (file: string, as: '.js' | '.d.ts'): string => `./${BUILT}/${file.replace(/\.[jt]s$/, as)}`;

/** The package.json a JackPack is published with: what a project needs of it, and what people read of it. */
function publishedAbout(about: About, entries: [path: string, file: string][], version: number): object {
  const { name, description, license, sideEffects, dependencies, peerDependencies } = about, { title, points, alpha, traits, jackpacks } = about[LISTED[0]] as About;
  return {
    name, version: npmVersion(version), description, license: license && licenseFile(license as string) !== LICENSE ? `SEE LICENSE IN ${LICENSE}` : license, type: 'module',
    exports: Object.fromEntries(entries.map(([path, file]) => [path, { types: inBuilt(file, '.d.ts'), default: inBuilt(file, '.js') }])),
    sideEffects: sideEffects === false ? false : undefined, dependencies, peerDependencies, [LISTED[0]]: { title, points, alpha, traits, jackpacks },
  };
}

/** The JackPack in this folder as a `.jackpack` of this version, its file's name and bytes: its traits listed
 * (`described`), then what `npm pack` makes of what whoever uses it needs: its code built (`compiled`), a package.json of
 * its own with the version as npm has it (`<n>.0.0`), its cover and its licence's text. Nothing else of the folder is
 * taken, and no script or program of it runs: a folder lent can hold anything. The same folder gives the same bytes: npm
 * packs every file with one time, in one order. */
export async function packedJackPack(folder: string, version = 1): Promise<{ name: string; file: Buffer; held: JackPack }> {
  if (!isVersion(version)) throw new Error(`A version is 1, 2, 3 …: not ${version}.`);
  const { card } = await described(folder), about = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as About, entries = entriesOf(about);
  if (about.type !== 'module') throw new Error(`${String(about.name)}: its package.json says "type": "module", as a JackPack is imported.`);
  const packing = mkdtempSync(join(tmpdir(), 'jackpack-')), copy = join(packing, 'package'), out = join(packing, 'packed');
  const put = (path: string, content: string | Uint8Array) => { mkdirSync(dirname(join(copy, path)), { recursive: true }); writeFileSync(join(copy, path), content); };
  try {
    for (const [file, code] of await compiled(folder, entries.map(([, file]) => file))) put(`${BUILT}/${file}`, code);
    put('package.json', `${JSON.stringify(publishedAbout(about, entries, version), null, 2)}\n`);
    if (card.license) put(LICENSE, card.licenseText!);
    const cover = besideIn(folder)(COVER);
    if (cover) put(COVER, cover);
    mkdirSync(out);
    await npm(copy, ['pack', '--ignore-scripts', '--loglevel=error', '--pack-destination', out]);
    const [packed] = readdirSync(out), file = readFileSync(join(out, packed!)), held = await jackpackOf(new Blob([new Uint8Array(file)]));
    return { name: jackpackFile(held.name, version), file, held };
  } finally {
    rmSync(packing, { recursive: true, force: true });
  }
}

/** A trait as a JackPack lists it: `verb walk`. */
export const traitSaid = ({ kind, name }: TraitAbout): string => `${kind} ${name}`;

/** A JackPack in a few lines: its name, version and what it is for, then each trait it lists. */
export const jackpackSaid = ({ name, version, card, traits }: JackPack): string =>
  [`${name} ${versionSaid(version)}: ${card.title}. ${card.about}`, ...traits.map(one => `  ${traitSaid(one)}`.padEnd(30) + ` ${one.about.split('\n')[0]}`)].join('\n');
