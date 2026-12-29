// A `.jackpack` added to a project, which depends on it then, kept in its ADDED; the JackPacks a project uses; and a
// project installed, with its scripts off: the JackPacks its package.json names from the platform, every other package from npm. Describing and packing
// a JackPack are the packer's (@jacklings/pack).

import { lstatSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { ADDED } from '@jacklings/create';
import { npm, writeWhole, type Npming } from '@jacklings/engine';
import { isAuthorsPack, isPackName, JACKPACK_BYTES, jackpackOf, NAMED, namedIn, packageJsonOf, packedJackPackIn, type JackPack } from '@jacklings/host';
import { besideIn, fileThere, latest, platformAddress, versionsThere, withValue, writtenIn, type Platform } from '@jacklings/pack';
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

/** Where a JackPack added is kept in a project, by its npm name and its version: `added/@mia/fences/2.tgz`, one
 * place for each name and version. npm takes a file only as a tarball. */
const keptOf = ({ name, version }: Pick<JackPack, 'name' | 'version'>): string => `${ADDED}/${name}/${version}.tgz`;

/** Throws if a folder on the way from a project to a file in it is a link: what is written there stays in the project. */
function noLinks(project: string, file: string): void {
  for (let at = dirname(file); at !== project; at = dirname(at))
    if (lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${at} is a link: a JackPack is kept in a folder of the project itself.`);
}

/** Throws if a project writes the JackPack of this name itself. */
function notWritten(project: string, name: string): void {
  const written = writtenIn(project).found.find(one => one.id === name);
  if (written) throw new Error(`${name} is written in this project, in ${written.folder}: a JackPack it writes is not added to it.`);
}

/** What makes a project depend on a JackPack and name `named` among its JackPacks, in its package.json, in the place of what it
 * wanted of it before, all checked before it is run; a file of it in ADDED that it wanted then goes, unless another dependency points at it too. */
function dependingOn(project: string, name: string, wants: string, named: string[]): () => void {
  const manifest = join(project, 'package.json'), text = readFileSync(manifest, 'utf8'), about = JSON.parse(text) as Record<string, unknown>;
  const section = Object.hasOwn(Object(about.devDependencies), name) && !Object.hasOwn(Object(about.dependencies), name) ? 'devDependencies' : 'dependencies';
  const dependencies = dependenciesIn(about), before = dependencies.filter(([one]) => one === name).flatMap(([, wanted]) => fileOf(project, wanted) ?? []);
  const others = new Set(dependencies.filter(([one]) => one !== name).map(([, wanted]) => fileOf(project, wanted)));
  const after = withValue(withValue(text, [section, name], wants), [...NAMED], named);
  return () => {
    writeWhole(manifest, after);
    for (const old of before) {
      if (old === fileOf(project, wants) || !isIn(join(project, ADDED), old) || others.has(old) || !lstatSync(old, { throwIfNoEntry: false })?.isFile()) continue;
      // It is added already: an old file that cannot go stays behind, and nothing depends on it.
      try { rmSync(old); } catch {}
    }
  };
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

/** Adds a `.jackpack` to a project: kept in its ADDED (`keptOf`), and depended on there; with it, the project names the
 * JackPacks it needs. Refused for one written in the project. npm is not run: installing the project installs it. */
export async function addedJackPack(file: Blob, project: string): Promise<JackPack> {
  const held = await jackpackOf(file), bytes = new Uint8Array(await file.arrayBuffer());
  notWritten(project, held.name);
  const path = keptOf(held), kept = join(project, path), depend = dependingOn(project, held.name, `file:${path}`, await namedWith(project, held.name, held.jackpacks ?? []));
  noLinks(project, kept);
  mkdirSync(dirname(kept), { recursive: true });
  noLinks(project, kept);
  writeWhole(kept, bytes);
  depend();
  return held;
}

/** Adds a JackPack on the platform to a project, by its name: depended on in any version, so installing brings its
 * newest; with it, the project names the JackPacks it needs. Refused for one written in the project, or not on the platform. */
export async function addedFromPlatform(name: string, project: string): Promise<void> {
  if (!isAuthorsPack(name)) throw new Error(`${name} is no name of a JackPack: they are called @author/name.`);
  notWritten(project, name);
  const newest = await latest(there(), 'jackpack', name), file = newest && await fileThere(there(), 'jackpack', name, newest.version);
  if (!file) throw new Error(`There is no JackPack ${name} on ${there().address}.`);
  dependingOn(project, name, '*', await namedWith(project, name, (await jackpackOf(new Blob([new Uint8Array(file)]))).jackpacks ?? []))();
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

/** A JackPack a project uses, as its package.json depends on it: `from` npm, or a file (`file:`, as `addedJackPack`
 * adds one). Of one from npm, what its package installed says; of one from a file, what the file says. */
export interface Used extends JackPack { from: 'npm' | 'file' }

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
 * (`written`, by name): one from npm once it is installed, one from a file in the project once the file is there.
 * Sorted by name. */
export async function usesOf(project: string, written: ReadonlySet<string>): Promise<Used[]> {
  const wanted = dependenciesIn(aboutOf(project)).filter(([name]) => isPackName(name) && !written.has(name));
  const used = await Promise.all(wanted.map(async ([name, wanted]): Promise<Used | null> => {
    const file = fileOf(project, wanted);
    if (file && !isIn(project, file)) return null;
    const held = await jackpackOfPackage(file ?? join(project, 'node_modules', name));
    return held && { ...held, from: file ? 'file' : 'npm' };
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

/** Installs a project with the computer's npm, its scripts off: what a project depends on runs nothing as it comes.
 * The JackPacks it names come from the platform, served for this install alone (`servedRegistry`), every other package from npm;
 * one from before projects named them names them first (`namedBy`). No
 * package-lock.json is read or written, and every package is resolved again (`npm update`), to the newest it asks for. */
export async function installProject(project: string, npming: Npming = {}): Promise<void> {
  return alone(project, async () => {
    if (!namedIn(aboutOf(project))) {
      const named = await namedBy(project), manifest = join(project, 'package.json');
      if (named.length) {
        writeWhole(manifest, withValue(readFileSync(manifest, 'utf8'), [...NAMED], named));
        npming.said?.(`Its package.json names its JackPacks now, which come from the platform: ${named.join(', ')}.`);
      }
    }
    return withRegistry(project, registry => install(project, registry, npming));
  });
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
 *  of the versions its package.json asks for; or would name its JackPacks first. */
export async function behindIn(project: string): Promise<boolean> {
  if (!namedIn(aboutOf(project)) && (await namedBy(project)).length) return true;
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
