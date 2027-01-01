// A folder published on the platform: packed under its author, unless the platform has it already, checked by its project's
// tests, and uploaded, by a person logged in or by the Jacklings release.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isLive, npm, sandboxReady } from '@jacklings/engine';
import { authorProblem, CARRIED, carriedIn, sameFileButVersion, versionSaid, WORDS, type PackRef, type Shelf } from '@jacklings/host';
import { idOfFolder, projectOf } from './folders.ts';
import { packedJackPack, traitSaid } from './jackpack.ts';
import { asRelease, bringsPosted, fileThere, hostOf, latest, platformAddress, releaseUpload, tokenRequest, type Brought, type Platform, type Uploaded } from './platform.ts';
import { packed, shelfOf } from './shared.ts';

/** Who publishes: the platform, the author they publish as, and how they upload a file to its shelf. */
export interface Publisher { at: Platform; author: string; upload: (to: Shelf, file: Buffer) => Promise<Uploaded> }

/** The Jacklings release, where a release token can be asked for: it publishes under the author it is given, the one the
 * release says, which the platform takes from the release only, with the token it is
 * given for the platform, asked for as it uploads. */
export function releaseOf(author: string): Publisher {
  const problem = authorProblem(author);
  if (problem) throw new Error(problem);
  const request = tokenRequest();
  if (!request) throw new Error('--release runs only where a release token can be asked for: what you write, you publish without it.');
  const at: Platform = { address: platformAddress() };
  return { at, author, upload: async (_, file) => releaseUpload(await asRelease(at.address, request), file) };
}

/** The Jacklings release says what the app installs at its first start: its stages and lenses there, by id. */
export async function releaseBringing(brings: Brought[]): Promise<void> {
  const request = tokenRequest();
  if (!request) throw new Error('The starter set is said only where a release token can be asked for.');
  const address = platformAddress();
  await bringsPosted(await asRelease(address, request), brings);
}

const blobOf = (bytes: Buffer): Blob => new Blob([new Uint8Array(bytes)]);

/** A JackPack a stage is built with: `@jacklings/body v2`. */
export const packSaid = ({ name, version }: PackRef): string => `${name} ${versionSaid(version)}`;

/** Runs the tests of the project a folder is in, and refuses if they fail. */
export async function tested(folder: string, say: (line: string) => void): Promise<void> {
  let project: string;
  try { project = projectOf(folder); } catch (error) { return say(`No tests ran: ${(error as Error).message}`); }
  const about = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')) as { scripts?: { test?: string } };
  if (!about.scripts?.test) return say(`No tests ran: ${project} has no test script.`);
  say(`npm test in ${project} …`);
  try { await npm(project, ['test']); } catch (error) { throw new Error(`${(error as Error).message}\nThe tests fail: nothing is published.`); }
  say('The tests pass.');
}

/** Refuses to publish live what is built with the SDK of a checkout, which nobody else has. */
function notOfCheckout(folder: string, at: Platform): void {
  if (!isLive(at.address)) return;
  let sdk: { checkout?: true };
  try { sdk = JSON.parse(readFileSync(join(projectOf(folder), 'node_modules', '@jacklings', 'stage', 'package.json'), 'utf8')) as typeof sdk; } catch { return; }
  if (sdk.checkout) throw new Error('This project has the SDK of a checkout, which is not released. Install it from npm first:  npx jacklings install');
}

/** Why a JackPack of this npm name is not of the author who publishes it, else null: its scope is that author. */
function scopeProblem(name: string, author: string): string | null {
  return name.startsWith(`@${author}/`) ? null
    : `${name}: a JackPack is called by its author's scope, ${author}: name it @${author}/${name.replace(/^@[^/]*\//, '')} in its package.json.`;
}

/** The id a folder is published under: a JackPack's its npm name, scoped with the author; a stage's or a lens's the
 * author's id for its folder. */
function idOf(folder: string, author: string, to: Shelf): string {
  if (to !== 'jackpack') return idOfFolder(folder, author);
  const { name } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name: string };
  const scope = scopeProblem(name, author);
  if (scope) throw new Error(scope);
  return name;
}

/** What is published, as a file: packed under its id as the next version there (1 for a new one); none where the newest
 * version there is what it would be, apart from its version (`already`). */
async function publishedFile(at: Platform, author: string, folder: string, to: Shelf): Promise<{ file: Buffer; said: string; carries: string } | { already: string }> {
  await sandboxReady();
  const id = idOf(folder, author, to), newest = await latest(at, to, id), version = (newest?.version ?? 0) + 1;
  const packing = to === 'jackpack' ? await packedJackPack(folder, version) : await packed(folder, { id, version });
  const there = newest && await fileThere(at, to, id, newest.version);
  if (newest && there && await sameFileButVersion(to, blobOf(packing.file), blobOf(there))) return { already: `${id} is already there as ${versionSaid(newest.version)}.` };
  const { file } = packing, card = 'held' in packing ? packing.held.card : packing.one.card;
  const holds = 'held' in packing ? packing.held.traits.map(traitSaid).join(', ') : packing.one.manifest.packs.map(packSaid).join(', ');
  const parts = await carriedIn(to, blobOf(file)), wide = Math.max(...parts.map(one => one.name.length));
  const carries = ['It carries:', ...parts.map(({ name, what, bytes }) => `  ${name.padEnd(wide)}  ${CARRIED[what]}, ${bytes} bytes`)].join('\n');
  return { file, carries, said: `The ${WORDS[to].one} ${id} ${versionSaid(version)}, ${file.length} bytes: "${card.title}"${holds ? `, with ${holds}` : ''}` };
}

/** How a folder is published: by whom, asked once the folder is known to be one to publish; `say` hears each step. */
export interface Publishing { publisher: () => Promise<Publisher>; say: (line: string) => void }

/** A folder packed as its next version on the platform, not uploaded yet. */
export interface Ready { at: Platform; carries: string; upload: () => Promise<void> }

/** Packs a stage, a lens or a JackPack written in a folder as `publisher`'s next version; none where the platform has it already. */
export async function readied(folder: string, { publisher, say }: Publishing): Promise<Ready | undefined> {
  const to = shelfOf(folder, 'publish'), { at, author, upload } = await publisher();
  notOfCheckout(folder, at);
  const published = await publishedFile(at, author, folder, to);
  if ('already' in published) return void say(published.already);
  const { file, said, carries } = published;
  say(said);
  return { at, carries, async upload() {
    const { id, version, url, added } = await upload(to, file);
    say(added ? `Uploaded: ${url}` : `${id} is already there as ${versionSaid(version)}.`);
  } };
}

/** Publishes a stage, a lens or a JackPack written in a folder, once its project's tests pass; `dryRun`: all but the upload,
 * saying what the file carries. */
export async function publish(folder: string, { dryRun, ...publishing }: Publishing & { dryRun?: boolean }): Promise<void> {
  const ready = await readied(folder, publishing), { say } = publishing;
  if (!ready) return;
  await tested(folder, say);
  if (!dryRun) return ready.upload();
  say(ready.carries);
  say(`Nothing is uploaded (--dry-run). It would go to ${hostOf(ready.at)}.`);
}
