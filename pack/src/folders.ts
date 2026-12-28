// What is one's own in a folder: a stage or a lens, a JackPack written in a project, the project it is in, and the id
// each is called by. Packing starts from here, and so does lending, the recorder's.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { WRITTEN } from '@jacklings/create';
import { isPackName, KIND_NAMES, KINDS, listedIn, LOCAL, type Shelf } from '@jacklings/host';
import { slug } from '@jacklings/scene';
import { kindIn } from './build.ts';

/** Whether a folder holds a stage or a lens. */
export const isOwnFolder = (folder: string): boolean => KIND_NAMES.some(kind => existsSync(join(folder, KINDS[kind].entry)));

/** Whether a folder is a JackPack: its package.json lists its traits under "jacklings": { "traits" }, `[]` until `jacklings describe` fills it. */
export function isJackPackFolder(folder: string): boolean {
  const about = join(folder, 'package.json');
  try {
    return existsSync(about) && Array.isArray(listedIn(JSON.parse(readFileSync(about, 'utf8'))));
  } catch {
    throw new Error(`${about} is no JSON.`);
  }
}

/** What is never a project, nor lent: the user's home folder, and the root of a disk. Said why, else null. */
export function noProject(folder: string): string | null {
  if (folder === dirname(folder)) return `${folder} is the root of a disk`;
  if (folder === resolve(homedir())) return `${folder} is your home folder`;
  return null;
}

/** Whether a folder is a project: it has a package.json, and it is not the home folder or the root of a disk. */
export const isProject = (folder: string): boolean => !noProject(folder) && existsSync(join(folder, 'package.json'));

/** The project a folder is in: the nearest project from it up. */
export function projectOf(folder: string): string {
  for (let at = resolve(folder); ; at = dirname(at)) {
    if (isProject(at)) return at;
    if (at === dirname(at)) throw new Error(`${resolve(folder)} is in no project: no folder from it up has a package.json (your home folder and the root of a disk are none).`);
  }
}

/** The id of the stage or lens of a folder, by its folder's name: LOCAL's, as it is built on this computer, or an
 * author's, as they publish it. */
export const idOfFolder = (folder: string, author = LOCAL): string => `${author}/${slug(basename(folder))}`;

/** A folder of one's own: a stage, a lens, or a JackPack written in a project; its id, a JackPack's its npm name. */
export interface Own { id: string; kind: Shelf; folder: string }

/** How many folders deep a project is looked into for stages and lenses: `stages/meadow` is two. */
const DEPTH = 3;

/** A folder in a lending that is not taken, and why. */
export interface Refused { folder: string; error: string }

/** The JackPacks written in a project: each folder of its WRITTEN with a package.json, by its npm name. `refused`: one
 * whose package.json is no JSON, or names no npm package. */
export function writtenIn(project: string): { found: Own[]; refused: Refused[] } {
  const folder = join(project, WRITTEN), found: Own[] = [], refused: Refused[] = [];
  const entries = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter(entry => entry.isDirectory() && !entry.name.startsWith('.')) : [];
  for (const one of entries.map(entry => join(folder, entry.name)).sort()) {
    const about = join(one, 'package.json');
    if (!existsSync(about)) continue;
    let name: unknown;
    try {
      ({ name } = JSON.parse(readFileSync(about, 'utf8')) as { name?: unknown });
    } catch {
      refused.push({ folder: one, error: `${about} is no JSON.` });
      continue;
    }
    if (isPackName(name)) found.push({ id: name, kind: 'jackpack', folder: one });
    else refused.push({ folder: one, error: `${about} names no npm package: a JackPack is called by its npm name.` });
  }
  return { found, refused };
}

/** The stages and lenses in a folder that can be lent, by their ids: the folder itself if it is one, or else those in
 * its folders, at most DEPTH deep, not in `node_modules`, a dot-folder or another project; and of a project, the
 * JackPacks written in it. `looked`: every folder
 * looked at, where one could come or go. `refused`: a folder that could not be read, or that holds a stage and a lens. */
export function foldersIn(root: string): { found: Own[]; looked: string[]; refused: Refused[] } {
  const found: Own[] = [], looked: string[] = [], refused: Refused[] = [];
  const look = (folder: string, depth: number) => {
    looked.push(folder);
    if (isOwnFolder(folder)) {
      try {
        return void found.push({ id: idOfFolder(folder), kind: kindIn(folder), folder });
      } catch (error) {
        return void refused.push({ folder, error: (error as Error).message });
      }
    }
    if (depth === DEPTH || (folder !== root && existsSync(join(folder, 'package.json')))) return;
    let entries;
    try {
      entries = readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') refused.push({ folder, error: `${folder} cannot be read: ${(error as Error).message}` });
      return;
    }
    for (const entry of entries.sort((one, other) => (one.name < other.name ? -1 : 1)))
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') look(join(folder, entry.name), depth + 1);
  };
  if (existsSync(root)) look(root, 0);
  if (isProject(root)) {
    const written = writtenIn(root);
    if (existsSync(join(root, WRITTEN))) looked.push(join(root, WRITTEN));
    found.push(...written.found);
    refused.push(...written.refused);
  }
  return { found, looked, refused };
}
