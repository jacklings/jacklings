// A folder packed into the file it is shared as: a stage or a lens as built here (LOCAL's) or under the id and version an
// author publishes it as, a JackPack as its `.jackpack`.

import { relative, resolve } from 'node:path';
import { sandboxReady, writeWhole } from '@jacklings/engine';
import { KINDS, kindOf, LOCAL, toFile, versionSaid, WORDS, type Built, type Shelf } from '@jacklings/host';
import { asId, ID, nameOf } from '@jacklings/scene';
import { built, kindIn } from './build.ts';
import { foldersIn, idOfFolder, isJackPackFolder, isOwnFolder, isProject } from './folders.ts';
import { jackpackSaid, OWN_NAME, packedJackPack } from './jackpack.ts';

/** Whether an id is an author's, as a file of a stage or a lens is called: author/name, not LOCAL's. */
export const isAuthors = (id: string): boolean => ID.test(id) && id.split('/')[0] !== LOCAL;

/** The id and version a stage or a lens of this computer is published under. */
export interface SharedAs { id: string; version: number }

/** A stage or a lens built, as its file and the file's name: as it is built, or under the id and version it is published
 * as, never LOCAL's. */
export async function shared(built: Built, as?: SharedAs): Promise<{ name: string; file: Buffer }> {
  if (as && (!isAuthors(as.id) || !Number.isInteger(as.version) || as.version < 1))
    throw new Error(`${built.manifest.id} is published under an author's id, author/name, not ${LOCAL}'s, and a version from 1 on: not ${as.id} ${versionSaid(as.version)}.`);
  const manifest = { ...built.manifest, ...as };
  return { name: `${nameOf(asId(manifest.id))}${KINDS[kindOf(manifest)].extension}`, file: Buffer.from(await (await toFile({ ...built, manifest })).arrayBuffer()) };
}

/** A folder with a stage or a lens, built as on this computer, and its file: as built, or under the id and version it is
 * published as. The one way to make it. */
export async function packed(folder: string, as?: SharedAs): Promise<{ one: Built; name: string; file: Buffer }> {
  await sandboxReady();
  const one = await built({ folder, id: idOfFolder(folder) });
  return { one, ...await shared(one, as) };
}

/** What a folder is shared as: a stage or a lens, or a JackPack; for another, what to give `command` instead is said. */
export function shelfOf(folder: string, command: string): Shelf {
  if (isJackPackFolder(folder)) return 'jackpack';
  if (isOwnFolder(folder)) return kindIn(folder);
  const [one] = isProject(folder) ? foldersIn(folder).found : [];
  throw new Error(`${folder} holds no stage or lens, and is no JackPack (its package.json would list its traits under "jacklings": { "traits": [] }): ${command} a stage or lens folder, e.g. ${one ? relative(process.cwd(), one.folder) : 'stages/meadow'}.`);
}

/** How a folder is packed: a stage or a lens as built here, or with `author` (and `version`, 1 unless given) as that
 * author publishes it; a JackPack under its own name, as `version` (1 unless given); into `out`, else a file of its own
 * name here. */
export interface Packing { author?: string; version?: number; out?: string }

/** Packs a folder into its file. → what it holds, and where it is. */
export async function pack(folder: string, { author, version, out }: Packing = {}): Promise<string> {
  if (shelfOf(folder, 'pack') === 'jackpack') {
    if (author) throw new Error(OWN_NAME);
    await sandboxReady();
    const { name, file, held } = await packedJackPack(folder, version), at = resolve(out ?? name);
    writeWhole(at, file);
    return `${jackpackSaid(held)}\nIt is in ${at}`;
  }
  if (!author && version !== undefined) throw new Error(`--version goes with --author: without it, the file is as built here, ${idOfFolder(folder)} v1.`);
  const as = author ? { id: idOfFolder(folder, author), version: version ?? 1 } : undefined;
  const { one, name, file } = await packed(folder, as), at = out ?? name, under = as ?? one.manifest;
  writeWhole(at, file);
  return `The ${WORDS[kindOf(one.manifest)].one} ${under.id} ${versionSaid(under.version)} is in ${at}`;
}
