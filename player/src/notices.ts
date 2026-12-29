// The licences of what a build holds of others, made by the build from the files that are really in it, for whoever gets it to
// read: each package's name, version and licence, and the text of it out of the package itself. Runs in Node.js, in the builds of
// the player, the recorder and any page that bundles the player (`@jacklings/player/notices`), whose own notices come with it.
// A licence that asks more than to be named (copyleft, or none at all) fails the build: whoever builds decides about it.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MARKS_NOTICE } from './marks.ts';

export interface Notice { name: string; version: string; licence: string; text: string }

interface About { name: string; version: string; license?: string; author?: string | { name: string } }

/** The sounds of the player (src/sounds), which are of no package. */
export const SOUND_NOTICES: Notice[] = [{
  name: 'ESE - WHOOSH - EPIC - Sword Smith', version: '(freesound 475893)', licence: 'CC0-1.0',
  text: 'A sound by EpicSoundEffects: https://freesound.org/s/475893/\nGiven to the public domain under Creative Commons CC0 1.0 Universal: https://creativecommons.org/publicdomain/zero/1.0/\nShortened, and made an MP3.',
}];

const PERMISSIVE = ['MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'BlueOak-1.0.0', 'Python-2.0', 'Zlib', 'CC0-1.0', 'Unlicense'];
const OURS = '@jacklings/';
/** Where one of our packages keeps the notices of what is built into it, in its folder. */
export const NOTICES = join('dist', 'notices.json');

/** The MIT licence as SPDX has it, for a package that names it and brings no text. */
const MIT = `MIT License

Copyright (c) <year> <copyright holders>

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const permissive = (licence: string): boolean =>
  licence.replace(/[()]/g, '').split(' OR ').some(choice => choice.split(' AND ').every(one => PERMISSIVE.includes(one.trim())));

/** The folder of the package a file is of; null for a file of one's own. */
export function packageOf(file: string): string | null {
  return /^.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+/.exec(file)?.[0] ?? null;
}

function standardText(folder: string, { name, license, author }: About): string {
  if (license !== 'MIT') throw new Error(`${name} brings no text of its licence, ${license}.`);
  const readme = readdirSync(folder).find(file => /^readme/i.test(file));
  const said = readme && /copyright (?:\(c\)|©) .*/i.exec(readFileSync(join(folder, readme), 'utf8'))?.[0].replace(/\[([^\]]+)\][[(][^\])]*[\])]/g, '$1').replace(/<[^>]*>|\.\s*$/g, '').replace(/\.\s*$/, '').trim();
  const by = typeof author === 'string' ? author.replace(/\s*[<(].*$/, '') : author?.name;
  return MIT.replace('Copyright (c) <year> <copyright holders>', said || `Copyright (c) ${by || `the authors of ${name}`}`);
}

function noticesIn(folder: string): Notice[] {
  const about = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as About, { name, version, license } = about;
  if (name.startsWith(OURS)) return existsSync(join(folder, NOTICES)) ? readNotices(join(folder, NOTICES)) : [];
  if (!license || !permissive(license)) throw new Error(`${name} ${version} is under ${license ?? 'no licence it names'}: whether it may be built in is to be decided first.`);
  const texts = (kind: RegExp) => readdirSync(folder).filter(file => kind.test(file)).sort().map(file => readFileSync(join(folder, file), 'utf8').trim());
  const licences = texts(/^(licen[cs]e|copying)/i);
  return [{ name, version, licence: license, text: [...(licences.length ? licences : [standardText(folder, about)]), ...texts(/^(notice|third)/i)].join('\n\n') }];
}

/** The notices of several, each package once in each version, by name. */
export function together(...lists: Notice[][]): Notice[] {
  const all = new Map(lists.flat().map(one => [`${one.name} ${one.version}`, one]));
  return [...all.values()].sort((one, other) => (one.name === other.name ? one.version.localeCompare(other.version) : one.name < other.name ? -1 : 1));
}

/** The notices of the packages these files are of. A build that holds nothing of others is a mistake in what it asked. */
export function noticesOf(files: Iterable<string>): Notice[] {
  const folders = new Set([...files].map(packageOf).filter(folder => folder !== null));
  const notices = together([...folders].flatMap(noticesIn));
  if (!notices.length) throw new Error('No package was found in what was built, so there are no notices.');
  return notices;
}

/** The files esbuild put into what it wrote, of its metafile. */
export const filesBuiltIn = ({ outputs }: { outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }> }, folder: string): string[] =>
  Object.values(outputs).flatMap(({ inputs }) => Object.entries(inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0).map(([file]) => join(folder, file)));

export const readNotices = (file: string): Notice[] => JSON.parse(readFileSync(file, 'utf8')) as Notice[];

/** All of them as one text, for a build that holds the player, and so the marks of the AIs. */
export const asText = (notices: Notice[]): string =>
  `This holds software of others, under these licences:\n\n${notices.map(({ name, version, licence }) => `- ${name} ${version}: ${licence}`).join('\n')}\n\n${MARKS_NOTICE}\n`
  + notices.map(({ name, version, licence, text }) => `\n${'='.repeat(80)}\n${name} ${version} (${licence})\n${'='.repeat(80)}\n\n${text}\n`).join('');
