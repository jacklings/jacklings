// The JackPacks a project uses, as its package.json says, one added to them or taken out; and a
// project installed, with its scripts off: the JackPacks its package.json names from the platform, every other package from npm. Describing and packing
// a JackPack are the packer's (@jacklings/pack).

import { lstatSync, mkdirSync, readFileSync, realpathSync, rmdirSync, rmSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { ADDED } from '@jacklings/create';
import { npm, writeWhole, type Npming } from '@jacklings/engine';
import { isAuthorsPack, isPackName, JACKPACK_BYTES, jackpackOf, NAMED, namedIn, packageJsonOf, packedJackPackIn, type JackPack, type Shelf } from '@jacklings/host';
import { besideIn, fileThere, foldersIn, importedBy, latest, platformAddress, versionsThere, withoutValue, withValue, writtenIn, type Platform } from '@jacklings/pack';
import { dependenciesIn } from './parts.ts';
import { neededBy, servedRegistry, type Registry } from './registry.ts';

const aboutOf = (project: string): Record<string, unknown> => JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')) as Record<string, unknown>;

/** Whether a path lies in a folder. */
const isIn = (folder: string, path: string): boolean => {
  const from = relative(folder, path);
  return from !== '' && !from.startsWith('..') && !isAbsolute(from);
};

/** Where a `file:` dependency points, in its project; null for one of npm. */
const fileOf = (project: string, wanted: string): string | null => (wanted.startsWith('file:') ? resolve(project, wanted.slice('file:'.length)) : null);

/** The version a JackPack of the platform is asked for in: any, so that installing brings its newest. */
const ANY = '*';

/** Where a JackPack added is kept in a project, by its npm name and its version: `added/@mia/fences/2.tgz`, one
 * place for each name and version. npm takes a file only as a tarball. */
const keptOf = ({ name, version }: Pick<JackPack, 'name' | 'version'>): string => `${ADDED}/${name}/${version}.tgz`;

/** Throws if a folder on the way from a project to a file in it is a link: what is written there stays in the project. */
function noLinks(project: string, file: string): void {
  for (let at = dirname(file); at !== project; at = dirname(at))
    if (lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${at} is a link: a JackPack is kept in a folder of the project itself.`);
}

/** Throws if a project writes the JackPack of this name itself; `so`: what follows from it. */
function notWritten(project: string, name: string, so: string): void {
  const written = writtenIn(project).found.find(one => one.id === name);
  if (written) throw new Error(`${name} is written in this project, in ${written.folder}: ${so}`);
}

/** A project's package.json written anew, to be installed: `undo` puts back the one before, where the project cannot be
 * installed so, unless it was saved since; `settle` keeps it. Either way each file in its ADDED that nothing depends on any more goes. */
interface Rewritten { undo(): void; settle(): void }

function rewritten(project: string, now: string): Rewritten {
  const manifest = join(project, 'package.json'), before = readFileSync(manifest, 'utf8'), added = join(project, ADDED);
  const filesIn = (text: string) => dependenciesIn(JSON.parse(text) as object).flatMap(([, wanted]) => fileOf(project, wanted) ?? []);
  const freed = (from: string, to: string) => {
    const wanted = new Set(filesIn(to));
    for (const file of filesIn(from)) {
      if (wanted.has(file) || !isIn(added, file) || !lstatSync(file, { throwIfNoEntry: false })?.isFile()) continue;
      // A file that cannot go stays behind, and nothing depends on it; a folder goes once it is empty.
      try {
        rmSync(file);
        for (let at = dirname(file); isIn(project, at); at = dirname(at)) rmdirSync(at);
      } catch {}
    }
  };
  writeWhole(manifest, now);
  return {
    undo() {
      if (readFileSync(manifest, 'utf8') !== now) return;
      writeWhole(manifest, before);
      freed(now, before);
    },
    settle: () => freed(before, now),
  };
}

/** A project's package.json, depending on a JackPack in the place of what it wanted of it before, and naming `named`. */
function dependingOn(project: string, name: string, wants: string, named: string[]): string {
  const text = readFileSync(join(project, 'package.json'), 'utf8'), about = JSON.parse(text) as Record<string, unknown>;
  const section = Object.hasOwn(Object(about.devDependencies), name) && !Object.hasOwn(Object(about.dependencies), name) ? 'devDependencies' : 'dependencies';
  return withValue(withValue(text, [section, name], wants), [...NAMED], named);
}

const there = (): Platform => ({ address: platformAddress() });

/** The JackPacks a project names with one more, `name`, which needs `needs`, and with what these need in their newest
 * versions: a project names each, also those only its JackPacks need. Throws where one is not on the platform, or is a
 * package the project has from npm. */
async function namedWith(project: string, name: string, needs: string[]): Promise<string[]> {
  const about = aboutOf(project), wanted = new Map(dependenciesIn(about)), written = new Set(writtenIn(project).found.map(one => one.id));
  const named = new Set(await namedBy(project, name)), before = new Set(named);
  if (isAuthorsPack(name)) named.add(name);
  const missing = needs.map(need => ({ need, by: name }));
  for (let next = missing.shift(); next; next = missing.shift()) {
    const { need, by } = next;
    if (named.has(need) || written.has(need)) continue;
    if (wanted.has(need) && !before.has(need)) throw new Error(`${by} needs the JackPack ${need}, but this project has a package of that name from npm: it cannot have both.`);
    const newest = await latest(there(), 'jackpack', need), file = newest && await fileThere(there(), 'jackpack', need, newest.version);
    if (!file) throw new Error(`${by} needs the JackPack ${need}, which is not on ${there().address}.`);
    named.add(need);
    for (const more of (await jackpackOf(new Blob([new Uint8Array(file)]))).jackpacks ?? []) missing.push({ need: more, by: need });
  }
  return [...named].sort();
}

/** A JackPack in its newest version on the platform, with its file. */
async function newestThere(name: string): Promise<{ held: JackPack; bytes: Buffer } | null> {
  const newest = await latest(there(), 'jackpack', name), bytes = newest && await fileThere(there(), 'jackpack', name, newest.version);
  return bytes ? { held: await jackpackOf(new Blob([new Uint8Array(bytes)])), bytes } : null;
}

const NOT_ADDED = 'a JackPack it writes is not added to it.';

/** A JackPack added to a project, which names those it needs with it: one of the platform by its name, in any version, so that
 * installing brings its newest; a `.jackpack` somebody gave one as that file, kept in the project's ADDED (`keptOf`). All is
 * checked before anything is written. */
async function added(project: string, { add, coming }: Adding): Promise<Rewritten> {
  if (typeof add === 'string') {
    if (!isAuthorsPack(add)) throw new Error(`${add} is no name of a JackPack: they are called @author/name.`);
    notWritten(project, add, NOT_ADDED);
  }
  const held = typeof add === 'string' ? (await newestThere(add))?.held : await jackpackOf(add);
  if (!held) throw new Error(`There is no JackPack ${String(add)} on ${there().address}.`);
  notWritten(project, held.name, NOT_ADDED);
  const before = namedOf(project), named = await namedWith(project, held.name, held.jackpacks ?? []);
  await coming?.([...new Set([held.name, ...named.filter(name => !before.includes(name))])]);
  if (typeof add === 'string') return rewritten(project, dependingOn(project, add, ANY, named));
  const path = keptOf(held), kept = join(project, path);
  noLinks(project, kept);
  mkdirSync(dirname(kept), { recursive: true });
  noLinks(project, kept);
  writeWhole(kept, new Uint8Array(await add.arrayBuffer()));
  return rewritten(project, dependingOn(project, held.name, `file:${path}`, named));
}

/** The package.json of a package installed in a project; null where it is not installed. */
function installedAbout(project: string, name: string): Record<string, unknown> | null {
  try {
    return aboutOf(join(project, 'node_modules', name));
  } catch {
    return null;
  }
}

/** The JackPacks a project names without `gone`: those it still depends on, those the ones it writes need, and what these need. Where one is
 * not installed, what it needs is not known: then all others stay named. */
function namedWithout(project: string, gone: string): string[] {
  const named = namedOf(project), needed = new Set([...dependenciesIn(aboutOf(project)).map(([name]) => name).filter(name => name !== gone), ...writtenIn(project).found.flatMap(one => neededBy(aboutOf(one.folder)))]);
  let known = true;
  for (const name of needed) {
    if (!named.includes(name)) continue;
    const about = installedAbout(project, name);
    if (about) for (const need of neededBy(about)) needed.add(need);
    else known = false;
  }
  return named.filter(name => needed.has(name) || (!known && name !== gone));
}

/** A JackPack taken out of a project: it depends on it no more. Refused for one it writes, or does not depend on. */
function removed(project: string, name: string): Rewritten {
  notWritten(project, name, 'delete that folder to be rid of it.');
  const about = aboutOf(project), sections = ['dependencies', 'devDependencies'].filter(section => Object.hasOwn(Object(about[section]), name));
  if (!sections.length) throw new Error(`This project does not use ${name}.`);
  const without = sections.reduce((text, section) => withoutValue(text, [section, name]), readFileSync(join(project, 'package.json'), 'utf8'));
  return rewritten(project, namedIn(about) ? withValue(without, [...NAMED], namedWithout(project, name)) : without);
}

/** Who in a project uses a JackPack, and does not build without it: the stages and lenses that import it, also while they do not build, and the
 * JackPacks, written in it or added to it, that need it. */
export async function usersOf(project: string, name: string): Promise<{ id: string; kind: Shelf }[]> {
  const { found } = foldersIn(project), own = new Set(found.map(one => one.id));
  const using = await Promise.all(found.map(async one => (one.kind === 'jackpack' ? neededBy(aboutOf(one.folder)) : await importedBy(one.folder)).includes(name)));
  return [...found.filter((_, at) => using[at]).map(({ id, kind }) => ({ id, kind })),
    ...(await usesOf(project, own)).filter(one => one.jackpack?.jackpacks?.includes(name)).map(one => ({ id: one.name, kind: 'jackpack' as const }))];
}

/** The JackPacks a project has as a file that is, byte for byte, the platform's newest version: by their name they are the
 * same, and stay the newest. None where the platform cannot be asked. */
async function alsoThere(project: string): Promise<string[]> {
  const files = dependenciesIn(aboutOf(project)).flatMap(([name, wanted]) => {
    const file = fileOf(project, wanted);
    return file && isIn(join(project, ADDED), file) && isAuthorsPack(name) ? [{ name, file }] : [];
  });
  return (await Promise.all(files.map(async ({ name, file }) => {
    const bytes = await bytesOf(file), newest = bytes && await newestThere(name).catch(() => null);
    return newest && bytes.equals(newest.bytes) ? [name] : [];
  }))).flat();
}

/** The JackPacks a project's package.json names. */
export const namedOf = (project: string): string[] => namedIn(aboutOf(project)) ?? [];

/** The JackPacks a project names; of one from before projects named them, those among what it needs that the platform has
 * (but for `but`, which is added now). Throws for a name that npm has too: which is meant, only its person can say. */
async function namedBy(project: string, but?: string): Promise<string[]> {
  const named = namedIn(aboutOf(project));
  if (named) return named;
  const found: string[] = [], asked = new Set<string>();
  for (let next = await namesIn(project); next.length;) {
    const asking = [...new Set(next)].filter(name => isAuthorsPack(name) && name !== but && !asked.has(name));
    next = [];
    for (const name of asking) {
      asked.add(name);
      const versions = await versionsThere(there(), 'jackpack', name);
      if (!versions.length) continue;
      if (await onNpm(project, name)) throw new Error(`${name} is a JackPack on ${there().address} and a package on npm too. Say in ${join(project, 'package.json')} which are JackPacks: "${NAMED[0]}": { "${NAMED[1]}": [ … ] } names them, and what it does not name comes from npm.`);
      found.push(name);
      const file = await fileThere(there(), 'jackpack', name, Math.max(...versions));
      if (file) next.push(...neededBy(await packageJsonOf(new Blob([new Uint8Array(file)])) as Record<string, unknown>));
    }
  }
  return found.sort();
}

async function onNpm(project: string, name: string): Promise<boolean> {
  const { failed } = await npmSays(project, ['view', name, 'name', '--loglevel=error']);
  if (failed && !/E404/.test(failed.message)) throw failed;
  return !failed;
}

/** A JackPack a project uses, as its package.json depends on it. `from`: the platform, a file in the project, or npm, for a package
 * that is a JackPack and that the project does not name as one. `wants`: the version asked for, as package.json has it. `jackpack`: what it says it
 * is, by its file, else as installed; null while neither is there. */
export interface Used { name: string; from: 'platform' | 'file' | 'npm'; wants: string; installed: boolean; jackpack: JackPack | null }

/** A file's bytes, if it is a file and not too big for a JackPack: no device, pipe or folder is read. */
async function bytesOf(path: string): Promise<Buffer | null> {
  const found = await stat(path).catch(() => null);
  return found?.isFile() && found.size <= JACKPACK_BYTES ? readFile(path).catch(() => null) : null;
}

/** What a package says it is, if it is a JackPack: a tarball npm packed, or the folder of a package. */
async function jackpackOfPackage(at: string): Promise<JackPack | null> {
  const folder = (await stat(at).catch(() => null))?.isDirectory(), bytes = await bytesOf(folder ? join(at, 'package.json') : at);
  if (!bytes) return null;
  try {
    return folder ? packedJackPackIn(JSON.parse(bytes.toString('utf8')), besideIn(at)) : await jackpackOf(new Blob([new Uint8Array(bytes)]));
  } catch {
    return null;
  }
}

/** The JackPacks a project uses, by its package.json's dependencies, also for development, but for those written in it
 * (`written`, by name): each it names as one, installed or not, and each other package that says it is one. Sorted by name. */
export async function usesOf(project: string, written: ReadonlySet<string>): Promise<Used[]> {
  const named = new Set(namedOf(project)), wanted = dependenciesIn(aboutOf(project)).filter(([name]) => isPackName(name) && !written.has(name));
  const used = await Promise.all(wanted.map(async ([name, wants]): Promise<Used | null> => {
    const file = fileOf(project, wants), held = await jackpackOfPackage(join(project, 'node_modules', name));
    const kept = file && isIn(project, file) ? await jackpackOfPackage(file) : null, jackpack = kept ?? held;
    if (!jackpack && !named.has(name)) return null;
    return { name, from: file ? 'file' : named.has(name) ? 'platform' : 'npm', wants, installed: !!held && (!kept || kept.version === held.version), jackpack };
  }));
  return used.filter(one => one !== null).sort((one, other) => (one.name < other.name ? -1 : 1));
}

const QUIET = ['--ignore-scripts', '--no-audit', '--no-fund'];

/** Where npm said a package is not, or not in the version asked for: escaped in a URL, or by its name. */
const MISSING = /404 Not Found - GET \S+\/(@[^/\s]+(?:%2f|\/)[^/\s]+)|No matching version found for (\S+)@/i;

/** npm's error, with a sentence first where a package is not there in the version asked for. */
function missingFrom(error: Error, project: string, { unnamed, refused }: Registry): never {
  const [, escaped, name = escaped && decodeURIComponent(escaped)] = MISSING.exec(error.message) ?? [];
  if (!name) throw error;
  const by = unnamed.get(name), unread = refused.get(name) ?? [];
  if (unread.length) throw new Error([`${name} cannot be installed in the version asked for: its author has to publish it again. To go on without it, take it out of your package.json.`, ...unread, error.message].join('\n'));
  throw new Error(`${by ? `${by} now needs the JackPack ${name}, which this project does not name. To take it:  npx jacklings add ${name}`
    : namedOf(project).includes(name) ? `${name} is not among the JackPacks on ${there().address} in the version asked for.`
    : `${name} is not on npm in the version asked for. If it is a JackPack:  npx jacklings add ${name}`}\n${error.message}`);
}

/** What a project needs, by name: what it depends on, also for development, and what the JackPacks written in it and
 * those added to it as files need; but for those written in it, which npm links, and those files. */
async function namesIn(project: string): Promise<string[]> {
  const written = writtenIn(project).found, own = new Set(written.map(one => one.id)), about = aboutOf(project);
  const files = dependenciesIn(about).flatMap(([name, wanted]) => {
    const file = fileOf(project, wanted);
    return file ? [{ name, file }] : [];
  });
  const added = await Promise.all(files.map(async ({ file }) => {
    const bytes = await bytesOf(file);
    return bytes ? await packageJsonOf(new Blob([new Uint8Array(bytes)])).catch(() => null) as Record<string, unknown> | null : null;
  }));
  for (const { name } of files) own.add(name);
  const names = [about, ...written.map(one => aboutOf(one.folder)), ...added.filter(one => one !== null)].flatMap(neededBy);
  return [...names, ...dependenciesIn(about).map(([name]) => name)].filter(name => !own.has(name));
}

/** The JackPacks served for a project: those it names, and those the JackPacks written in it name, but for what is in it itself. */
async function servedIn(project: string): Promise<string[]> {
  const written = writtenIn(project).found, own = new Set([...written.map(one => one.id), ...dependenciesIn(aboutOf(project)).filter(([, wanted]) => fileOf(project, wanted)).map(([name]) => name)]);
  return [...namedOf(project), ...written.flatMap(one => namedOf(one.folder))].filter(name => !own.has(name));
}

/** A JackPack to add: its name on the platform, or its file. `coming`: told the names of what comes, itself first, before it does. */
export interface Adding { add: string | Blob; coming?(names: string[]): void | Promise<void> }

/** What is changed of a project's JackPacks as it is installed: one added, or one removed, by its name. */
export type JackPackChange = Adding | { remove: string };

/** Installs a project with the computer's npm, its scripts off: what a project depends on runs nothing as it comes.
 * The JackPacks it names come from the platform, served for this install alone (`servedRegistry`), every other package from npm.
 * No package-lock.json is read or written, and every package is resolved again (`npm update`), to the newest it asks for.
 * With a `change`, a JackPack is added or removed by it: where the project cannot be installed so, its package.json is as it was. */
export async function installProject(project: string, npming: Npming = {}, change?: JackPackChange): Promise<void> {
  return alone(project, async () => {
    if (!change || 'remove' in change) await namedFirst(project, npming);
    await filesByName(project);
    const made = change && ('add' in change ? await added(project, change) : removed(project, change.remove));
    try {
      await withRegistry(project, registry => install(project, registry, npming));
    } catch (error) {
      made?.undo();
      throw error;
    }
    made?.settle();
  });
}

/** A project from before projects named their JackPacks names them (`namedBy`); adding one does too. */
async function namedFirst(project: string, npming: Npming): Promise<void> {
  if (namedIn(aboutOf(project))) return;
  const named = await namedBy(project), manifest = join(project, 'package.json');
  if (!named.length) return;
  writeWhole(manifest, withValue(readFileSync(manifest, 'utf8'), [...NAMED], named));
  npming.said?.(`Its package.json names its JackPacks now, which come from the platform: ${named.join(', ')}.`);
}

/** A project that has JackPacks of the platform as files, as the app once added them, has them by their name (`alsoThere`). */
async function filesByName(project: string): Promise<void> {
  for (const name of await alsoThere(project)) rewritten(project, dependingOn(project, name, ANY, await namedWith(project, name, []))).settle();
}

const installing = new Map<string, Promise<unknown>>();

/** One install of a project at a time: the next waits until the one before has ended, stopped ones too. */
function alone<Done>(project: string, run: () => Promise<Done>): Promise<Done> {
  const at = realpathSync(project), mine = (installing.get(at) ?? Promise.resolve()).then(run, run);
  installing.set(at, mine);
  const over = () => { if (installing.get(at) === mine) installing.delete(at); };
  mine.then(over, over);
  return mine;
}

/** Whether installing a project would bring a newer version of a package it depends on than is installed, as npm says it
 *  of the versions its package.json asks for; or would change its package.json first (`namedFirst`, `filesByName`). */
export async function behindIn(project: string): Promise<boolean> {
  if ((!namedIn(aboutOf(project)) && (await namedBy(project)).length) || (await alsoThere(project)).length) return true;
  return withRegistry(project, registry => isBehind(project, registry));
}

/** What npm says, and whether it did what it was asked. */
async function npmSays(project: string, args: string[], npming: Npming = {}): Promise<{ said: string; failed: Error | null }> {
  const lines: string[] = [];
  const failed = await npm(project, args, { ...npming, said: line => lines.push(line) }).then(() => null, (error: Error) => error);
  return { said: lines.join('\n'), failed };
}

async function withRegistry<Done>(project: string, run: (registry: Registry) => Promise<Done>): Promise<Done> {
  const { said, failed } = await npmSays(project, ['config', 'get', 'registry']), npms = said.split('\n').find(line => URL.canParse(line));
  if (!npms) throw failed ?? new Error(`npm names no registry: ${said}`);
  const registry = await servedRegistry(npms, there(), await servedIn(project));
  try {
    return await run(registry);
  } finally {
    registry.close();
  }
}

async function install(project: string, registry: Registry, npming: Npming): Promise<void> {
  await npm(project, ['update', '--no-package-lock', ...registry.args, ...QUIET], { ...npming, env: registry.env }).catch((error: Error) => missingFrom(error, project, registry));
}

async function isBehind(project: string, registry: Registry): Promise<boolean> {
  // npm fails too where it found one that is behind: what it said tells.
  const { said, failed } = await npmSays(project, ['outdated', '--json', '--loglevel=error', ...registry.args], { env: registry.env });
  let outdated: Record<string, unknown>;
  try { outdated = JSON.parse(said || '{}') as Record<string, unknown>; } catch { throw failed ?? new Error(said); }
  if (outdated.error) throw failed ?? new Error(said);
  type Outdated = { current?: string; wanted?: string };
  return Object.values(outdated).flat().some(one => (one as Outdated).current !== (one as Outdated).wanted);
}
