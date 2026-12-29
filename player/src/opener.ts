// The opener: before a scene plays from its start, Jacklings presents it; then whose it is, then what this is, line by
// line, then its stage's teaser, one at a time, as words on screen; then it plays. It is the viewer's, never the scene's: it comes every time a
// scene plays from there, also when one goes back to it.

import type { Bundle } from '@jacklings/scene';
import type { By } from './maker.ts';
import { COMES, LEAVES } from './motion.ts';
import { SOUNDS, type Cue } from './sounds.ts';

/** What this is, said to anyone who has never seen a scene, a line at a time. */
export const OPENER_LINES = ['Real AIs. Left alone.', 'What will they do?'] as const;
/** Seconds a line is read: to be caught, and for each of its words. They are short, so they pass faster than a film's. Then it leaves. */
export const LINE_SECONDS = { itself: 0.7, word: 0.23 } as const;
/** Seconds into a scene that still are its beginning, for one who goes back to it by hand. */
export const BEGINNING = 1;
/** Seconds Jacklings presents the scene, before the words, leaving included. */
export const PRESENTS_SECONDS = 1.6;

/** One picture of the opener: Jacklings presenting, whose scene it is, or a line. */
export type Picture = { shows: 'presents'; seconds: number } | { shows: 'whose'; by: By; seconds: number } | { shows: 'line'; text: string; seconds: number };

const read = (words: number): number => LINE_SECONDS.itself + LINE_SECONDS.word * words + LEAVES;
const line = (text: string): Picture => ({ shows: 'line', text, seconds: read(text.split(/\s+/).length) });
/** "A scene by" and a name, however long. */
const WHOSE_WORDS = 4;

/** The opener of a scene, one picture after another: Jacklings presents, whose it is where a name is given, what this is, the stage's teaser. */
export function picturesOf(bundle: Pick<Bundle, 'stage'>, by?: By): Picture[] {
  const teaser = bundle.stage.card.teaser.trim();
  return [{ shows: 'presents', seconds: PRESENTS_SECONDS }, ...by ? [{ shows: 'whose', by, seconds: read(WHOSE_WORDS) } as const] : [], ...OPENER_LINES.map(line), ...teaser ? [line(teaser)] : []];
}

/** The whoosh each picture comes with, in seconds: the swell heard before it lands, then how long it is heard and dies away. */
const WHOOSH = { swell: 0.36, seconds: 1.4, fades: 0.7, level: 0.25 } as const;

/** Where the opener's clock begins: before its first picture, as its whoosh swells. */
export const OPENS = COMES - WHOOSH.swell;

/** Each picture's whoosh: it swells while the picture before leaves, and is loudest as the words are there. The last one rings out to the opener's end. */
export function cuesOf(pictures: readonly Picture[]): Cue[] {
  const { lands, seconds: whole } = SOUNDS.whoosh, from = lands - WHOOSH.swell, end = pictures.reduce((sum, one) => sum + one.seconds, 0);
  let comes = 0;
  return pictures.map((picture, index) => {
    const at = comes + OPENS, last = index === pictures.length - 1;
    comes += picture.seconds;
    const seconds = last ? Math.min(end - at, whole - from) : WHOOSH.seconds;
    return { sound: 'whoosh', at, from, seconds, fades: last ? seconds - WHOOSH.fades : WHOOSH.fades, level: WHOOSH.level };
  });
}

/** Whether the opener shows, and how far it is. */
export class Opening {
  /** None while it does not show. */
  private pictures: Picture[] = [];
  /** What is heard with them, on the opener's clock. */
  cues: readonly Cue[] = [];
  /** The opener's clock: seconds since its first picture came, less than 0 before it. */
  time: number = OPENS;
  /** Whether the scene waits at its beginning: played from there, it opens. */
  private waits = false;

  get shows(): boolean {
    return this.pictures.length > 0;
  }

  /** The scene is put somewhere, at its beginning or elsewhere: an opener that shows gives way. */
  put(atBeginning: boolean): void {
    this.waits = atBeginning;
    this.skip();
  }

  /** The scene plays from where it was put. */
  play(bundle: Pick<Bundle, 'stage'>, by?: By): void {
    if (!this.waits) return;
    this.waits = false;
    this.pictures = picturesOf(bundle, by);
    this.cues = cuesOf(this.pictures);
    this.time = OPENS;
  }

  /** Time passes. */
  tick(passed: number): void {
    if (!this.shows) return;
    this.time += passed;
    if (!this.showing()) this.skip();
  }

  skip(): void {
    this.pictures = [];
    this.cues = [];
  }

  /** The picture showing now, and how far it is; null while it does not show. */
  showing(): Picture & { since: number } | null {
    let since = this.time;
    for (const picture of this.pictures) {
      if (since < picture.seconds) return { ...picture, since };
      since -= picture.seconds;
    }
    return null;
  }
}
