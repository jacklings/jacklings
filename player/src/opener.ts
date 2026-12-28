// The opener: before a scene plays from its start, Jacklings presents it; then what this is, then its stage's teaser,
// one at a time, as words on screen; then it plays. It is the viewer's, never the scene's: it comes every time a
// scene plays from there, also when one goes back to it.

import type { Bundle } from '@jacklings/scene';

/** What this is, said to anyone who has never seen a scene. */
export const OPENER_LINE = 'Real AIs. Nobody tells them what to do.';
/** Seconds a line shows: to come and go, and for each of its words. They are short, so they pass faster than a film's. */
export const LINE_SECONDS = { itself: 0.7, word: 0.23 } as const;
/** Seconds into a scene that still are its beginning, for one who goes back to it by hand. */
export const BEGINNING = 1;
/** Seconds Jacklings presents the scene, before the words. */
export const PRESENTS_SECONDS = 1.6;

/** One picture of the opener: Jacklings presenting, or a line. */
export type Picture = { shows: 'presents'; seconds: number } | { shows: 'line'; text: string; seconds: number };

const line = (text: string): Picture => ({ shows: 'line', text, seconds: LINE_SECONDS.itself + LINE_SECONDS.word * text.split(/\s+/).length });

/** The opener of a scene, one picture after another: Jacklings presents, what this is, the stage's teaser. */
export function picturesOf(bundle: Pick<Bundle, 'stage'>): Picture[] {
  const teaser = bundle.stage.card.teaser.trim();
  return [{ shows: 'presents', seconds: PRESENTS_SECONDS }, line(OPENER_LINE), ...teaser ? [line(teaser)] : []];
}

/** Whether the opener shows, and how far it is. */
export class Opening {
  /** The pictures still to show, the first showing now; none while it does not show. */
  private pictures: Picture[] = [];
  /** Seconds the first has shown. */
  private since = 0;
  /** Whether the scene waits at its beginning: played from there, it opens. */
  private waits = false;

  get shows(): boolean {
    return this.pictures.length > 0;
  }

  /** The scene is put somewhere, at its beginning or elsewhere: an opener that shows gives way. */
  put(atBeginning: boolean): void {
    this.waits = atBeginning;
    this.pictures = [];
  }

  /** The scene plays from where it was put. */
  play(bundle: Pick<Bundle, 'stage'>): void {
    if (!this.waits) return;
    this.waits = false;
    this.pictures = picturesOf(bundle);
    this.since = 0;
  }

  /** Time passes. */
  tick(passed: number): void {
    if (!this.shows) return;
    this.since += passed;
    if (this.since < this.pictures[0]!.seconds) return;
    this.pictures.shift();
    this.since = 0;
  }

  skip(): void {
    this.pictures = [];
  }

  /** The picture showing now, and how far it is; null while it does not show. */
  showing(): Picture & { since: number } | null {
    const picture = this.pictures[0];
    return picture ? { ...picture, since: this.since } : null;
  }
}
