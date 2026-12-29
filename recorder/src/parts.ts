// Where the recorder finds what it is made of besides its own code: the SDK packages, the player, the builder and the
// sandbox; and whether a project is installed. Node finds each package from where this code is.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCOPE, SDK_PACKAGES } from '@jacklings/host';
import { writtenIn } from '@jacklings/pack';

/** The SDK packages a release brings: those a stage or a lens imports, and those they are made of. */
export const SHIPPED = [...SDK_PACKAGES, ...['record', 'scene', 'host'].map(name => `${SCOPE}/${name}`)];
/** What runs beside a bundle as it is, never inside it: each brings files of its own that it finds beside its code, a
 * binary or a project's template. */
export const BESIDE = ['esbuild', 'typescript', 'quickjs-emscripten-core', '@jitl/quickjs-wasmfile-release-sync', '@jacklings/create'];
/** A bundle draws posters with the player, and the files of three.js a page loads with it. */
export const PLAYER = '@jacklings/player';
export const THREE = 'three';
export const RECORDER = '@jacklings/recorder';

export function packageFolder(name: string): string {
  for (let folder = dirname(fileURLToPath(import.meta.resolve(name))); ; folder = dirname(folder)) {
    const about = join(folder, 'package.json');
    if (existsSync(about) && (JSON.parse(readFileSync(about, 'utf8')) as { name?: string }).name === name) return folder;
    if (folder === dirname(folder)) throw new Error(`The package ${name} is not there.`);
  }
}

/** When npm last finished installing a project: the time of `node_modules/.package-lock.json`, which it writes last
 * (ms); null if it never did. */
export const installedAt = (project: string): number | null => statSync(join(project, 'node_modules', '.package-lock.json'), { throwIfNoEntry: false })?.mtimeMs ?? null;

type About = { dependencies?: unknown; devDependencies?: unknown; workspaces?: unknown };

/** What a package.json depends on, also for development: by name, what it wants of each. */
export function dependenciesIn(about: About): [name: string, wanted: string][] {
  return [about.dependencies, about.devDependencies].flatMap(section => (section && typeof section === 'object' ? Object.entries(section) : []))
    .filter((one): one is [string, string] => typeof one[1] === 'string');
}

/** Whether a project's `workspaces` take in a folder of it, as npm links one: an entry that is its path, or its parent's
 * with `/*`. */
function takenIn(about: About, project: string, folder: string): boolean {
  const path = relative(project, folder).split(sep).join('/'), entries = about.workspaces;
  return Array.isArray(entries) && entries.some(entry => entry === path || entry === `${posix.dirname(path)}/*`);
}

/** What a project brings in, by name: what its package.json depends on, also for development, and each JackPack written in it that its
 * `workspaces` take in, which npm links. `missing`: what of it is not in its node_modules (`node_modules/<name>/package.json`). */
export function broughtIn(project: string): { names: string[]; missing: string[] } {
  const about = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')) as About;
  const names = [...dependenciesIn(about).map(([name]) => name), ...writtenIn(project).found.filter(one => takenIn(about, project, one.folder)).map(one => one.id)];
  return { names, missing: names.filter(name => !existsSync(join(project, 'node_modules', name, 'package.json'))) };
}

/** Whether a project is installed: nothing it brings in is missing, and npm finished (`installedAt`). One that brings in nothing is. */
export function isInstalled(project: string): boolean {
  try {
    const { names, missing } = broughtIn(project);
    return !names.length || (installedAt(project) !== null && !missing.length);
  } catch {
    return false;
  }
}
