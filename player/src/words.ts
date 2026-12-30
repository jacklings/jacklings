// The words that show on the stage at a moment, each with the jackling whose they are: what was said aloud last, and in
// a film the line a take quotes. How big they are, how long they stay and how far they scrolled follow from
// their text and the seconds since they came, so every way to a moment shows the same.

import type { Looks, Loudness } from '@jacklings/looks';
import { LAPSE, STAYS, aloud, readingSeconds, spoken, voiced, type Timed } from '@jacklings/scene';
import type { Playback } from './playback.ts';
import { rate } from './screening.ts';

/** `line`: the line of the record they are. `since`: seconds since they came. `quoted`: a film's take quotes them; they stay as long as it lasts, and show wherever their jackling is. */
export interface Words { who: number; line: number; text: string; shape: 'said' | 'thought'; loudness?: Loudness; quoted?: true; since: number }

/** Pixels of the type, in a picture `USUAL_WIDE` wide: up to so many letters it is biggest, more take the same room until it is smallest. */
export const TYPE = { biggest: 32, smallest: 14, letters: 12 };
const COMES = 0.25, GOES = 0.5;

/** What one says, shown beside its name: without that name, where it begins with it itself, as "Snow: " or "Snow here: ". */
export function unnamed(text: string, name: string): string {
  const [own] = [`${name}:`, `${name} here:`].filter(start => text.startsWith(start));
  return own === undefined ? text : text.slice(own.length).trim() || text;
}

const within = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));

export const typeSize = (text: string): number => within(TYPE.biggest * Math.sqrt(TYPE.letters / Math.max(text.length, 1)), TYPE.smallest, TYPE.biggest);

/** The widest a line of it is, in times its type size: a longer text is wider as well as higher. */
export const lineWidth = (text: string): number => within(Math.sqrt(1.9 * text.length), 10, 24);

const readIn = (text: string): number => Math.min(STAYS.most, readingSeconds(text));
export const staysFor = (text: string): number => Math.max(STAYS.least, readIn(text));

/** How far a text is scrolled, 0 to 1, of which the part `shows` is in sight at once: the line that is read is in the middle, but for the first and the last ones. */
export function scrolled(text: string, since: number, shows: number): number {
  if (shows >= 1) return 0;
  const read = within((since - 0.5) / Math.max(readIn(text) - 1, 0.001), 0, 1);
  return within((read - shows / 2) / (1 - shows), 0, 1);
}

/** 0 to 1. */
export const opacityOf = ({ text, since, quoted }: Pick<Words, 'text' | 'since' | 'quoted'>): number =>
  within(Math.min(since / COMES, quoted ? 1 : (staysFor(text) - since) / GOES), 0, 1);

/** What each said last, as long as it stays. `since`: seconds since a second of the record, as whoever watches lived them. `from`: no line before it. */
export function saidAt(playback: Playback, looks: Looks, step: number, since: (t: number) => number, from = 0): Words[] {
  const found = new Map<number, Words>(), over = new Set<number>();
  for (let at = step; at >= from; at--) {
    const line = playback.lines[at]!, { who, did } = playback.script[at]!, ago = since(line.t);
    if (ago > STAYS.most) break;
    if (who === undefined || over.has(who) || !playback.sees(line)) continue;
    if (did === 'enters' || did === 'dies' || did === 'exits') over.add(who);
    const said = aloud(line, looks);
    if (!said) continue;
    over.add(who);
    const text = unnamed(said.text, playback.nameOf(who));
    if (ago < staysFor(text)) found.set(who, { who, line: at, text, shape: 'said', ...said.loudness && { loudness: said.loudness }, since: ago });
  }
  return [...found.values()].sort((one, other) => one.line - other.line);
}

/** The line a take quotes: a thought where nobody said it aloud. */
export function quotedIn(shot: Timed, { lines, nameOf }: Playback, looks: Looks, since: number): Words | undefined {
  if (shot.shot !== 'take' || !shot.voice) return undefined;
  const line = lines[shot.voice.step], words = spoken(line, looks);
  if (!words || !line || !('who' in line)) return undefined;
  return { who: line.who, line: shot.voice.step, text: unnamed(voiced(shot.voice, lines, looks), nameOf(line.who)), shape: aloud(line, looks) ? 'said' : 'thought', ...words.loudness && { loudness: words.loudness }, quoted: true, since };
}

/** The words of a shot, `since` seconds into it: its quote, and what the others say in its lines, unless it is a time-lapse. */
export function wordsIn(shot: Timed, playback: Playback, looks: Looks, step: number, since: number): Words[] {
  if (shot.shot === 'card') return [];
  const quoted = quotedIn(shot, playback, looks, since), pace = rate(shot);
  const said = pace > LAPSE ? [] : saidAt(playback, looks, step, t => since - (pace > 0 ? (t - shot.first) / pace : 0), shot.from);
  return [...said.filter(words => words.who !== quoted?.who), ...quoted ? [quoted] : []];
}
