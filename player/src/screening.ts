// A film as it is screened: its shots laid out in time, each cut filmed from another side, the
// takes that introduce its jacklings, and its credits after the last shot.

import type { Line } from '@jacklings/record';
import { MOST_SOLO, CREDITS, introductions, reel, rollSeconds, type Credited, type Film, type Timed } from '@jacklings/scene';
import { lastSeen, type Billed } from './jacklings.ts';

export type Credit = { kind: 'opening' } | { kind: 'portrait'; jackling: number } | { kind: 'roll' } | { kind: 'crew' } | { kind: 'maker' };

export interface Screening {
  shots: Timed[];
  length: number;
  credits: Map<number, Credit>;
  introduced: Map<number, number>;
  angles: number[];
}

export const NO_FILM: Screening = { shots: [], length: 0, credits: new Map(), introduced: new Map(), angles: [] };

export const rate = (shot: Timed): number => (shot.last - shot.first) / Math.max(shot.end - shot.start, 0.001);

export function screening(film: Film | undefined, lines: readonly Line[], starring: readonly Billed[], scene: Credited): Screening {
  const { shots, length } = reel(film, lines);
  if (!shots.length) return NO_FILM;
  const credits = new Map<number, Credit>(), introduced = introductions(shots), end = shots.at(-1)!.last;
  let over = length;
  const add = (credit: Credit, seconds: number, shot: Timed) => {
    credits.set(shots.push({ ...shot, start: over, end: over + seconds }) - 1, credit);
    over += seconds;
  };
  const card = (text: string, chapter = false): Timed => ({ shot: 'card', text, ...chapter && { chapter: true as const }, start: 0, end: 0, first: end, last: end });
  add({ kind: 'opening' }, CREDITS.opening, card('Starring', true));
  if (starring.length <= MOST_SOLO) {
    for (const { number, note } of starring) {
      const step = note?.moment ?? lastSeen(lines, number), t = lines[step]?.t ?? end;
      add({ kind: 'portrait', jackling: number }, CREDITS.portrait, { shot: 'take', from: step, to: step, seconds: CREDITS.portrait, on: number, close: true, view: 'low', start: 0, end: 0, first: t, last: t });
    }
    add({ kind: 'crew' }, CREDITS.crew, card('Made by'));
  } else add({ kind: 'roll' }, rollSeconds(scene), card('Starring'));
  add({ kind: 'maker' }, CREDITS.maker, card('Made with Jacklings'));
  let angle = 0.6, before: number | undefined | null = null;
  const angles = shots.map(shot => {
    if (shot.shot === 'card') return angle;
    angle += before === (shot.on ?? undefined) && before !== undefined ? 0.5 : 2.4;
    before = shot.on;
    return angle;
  });
  return { shots, length: over, credits, introduced, angles };
}

export function shotAt(shown: Screening, seconds: number): { index: number; along: number } {
  const found = shown.shots.findIndex(shot => seconds < shot.end), index = found < 0 ? shown.shots.length - 1 : found, shot = shown.shots[index];
  return { index, along: shot ? Math.min(1, Math.max(0, (seconds - shot.start) / Math.max(shot.end - shot.start, 0.001))) : 0 };
}

export function screenOf(shown: Screening, lines: readonly Line[], step: number): number | undefined {
  const shot = shown.shots.find((one, at) => one.shot === 'take' && !shown.credits.has(at) && one.from <= step && step <= one.to);
  if (!shot) return undefined;
  const part = shot.last > shot.first ? ((lines[step]?.t ?? 0) - shot.first) / (shot.last - shot.first) : 0;
  return shot.start + (shot.end - shot.start) * Math.min(1, Math.max(0, part));
}

export function chapterAt(shown: Screening, seconds: number): string | undefined {
  const found = shown.shots.findLast(shot => shot.shot === 'card' && shot.chapter && shot.start <= seconds);
  return found?.shot === 'card' ? found.text : undefined;
}
