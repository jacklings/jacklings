// A scene's record as it plays: the things viewers see at a moment (record's `viewing`), and what
// is going on at it: changes that take their time, and effects that last. Going back folds the record anew.

import { memberOf, type Member } from '@jacklings/scene';
import { allPhases, keyOf, lengthOf, lineAt, phaseLeft, phasePlace, scriptOf, startOf, stretchesOf, take, thingOf, viewing, type Change, type Effect, type Line, type Phase, type Scripted, type Stretch, type ThingState } from '@jacklings/record';

/** Seconds an effect is shown at most that does not say how long it lasts. */
export const MOMENT = 2.5;
/** Steps a second along a path whose change does not say how long it takes. */
export const STEPS = 3.5;

/** Seconds a change takes: as long as it says, else as long as its path is. */
const lastsOf = (line: Change): number => line.over ?? (line.path ? (line.path.length - 1) / STEPS : 0);

/** `was`: the thing before the change; `key`: the thing's key after it. */
export type Going = { number: number; until: number } & ({ line: Change; was: ThingState; key: string } | { line: Effect; was?: undefined; key?: undefined });

/** The key a thing has after a change: one that is held, or put back in the grid, is known by another. */
function keyAfter(was: ThingState, line: Change): string {
  const one = new Map([[keyOf(was), was]]);
  take(one, line);
  return [...one.keys()][0] ?? keyOf(was);
}

export interface Moment {
  /** The last line that has happened; -1 before the first. */
  number: number;
  things: ReadonlyMap<string, ThingState>;
  revealed: boolean;
  going: readonly Going[];
}

export class Playback {
  readonly lines: Line[] = [];
  /** The part of each line, at its number. */
  readonly script: Scripted[] = [];
  jacklings: Member[] = [];

  readonly member = (number: number): Member => memberOf(this.jacklings, number);
  readonly nameOf = (number: number): string => this.member(number).name;
  /** Whether viewers may see the line at the moment last shown. */
  readonly sees = (line: Line): boolean => this.viewers.sees(line);

  private viewers = viewing();
  private taken = -1;
  private shown = -Infinity;
  private going: Going[] = [];
  private stretches: { read: number; list: Stretch[] } = { read: 0, list: [] };
  private readonly changing = new Set<number>();

  add(lines: readonly Line[]): void {
    const from = this.lines.length;
    for (const line of lines) {
      this.lines.push(line);
      if ((line.type === 'enter' || line.type === 'change' || line.type === 'exit') && line.of !== undefined && !line.secret) this.changing.add(line.of);
    }
    for (const part of scriptOf(lines, startOf(this.lines).phases)) this.script.push({ ...part, number: part.number + from });
  }

  /** Whether all is revealed at the moment last shown: then nothing is secret. */
  get revealed(): boolean {
    return this.viewers.revealed;
  }

  get length(): number {
    return lengthOf(this.lines);
  }

  private stretched(): Stretch[] {
    if (this.stretches.read !== this.lines.length) this.stretches = { read: this.lines.length, list: stretchesOf(this.lines) };
    return this.stretches.list;
  }

  /** The phase going on at a second, and the second it began. */
  phaseAt(seconds: number): { phase: Stretch; since: number } | undefined {
    const phase = this.stretched().findLast(one => this.lines[one.from]!.t <= seconds);
    return phase && { phase, since: this.lines[phase.from]!.t };
  }

  /** Whether the scene has more than one phase. */
  get phased(): boolean {
    return allPhases(startOf(this.lines).phases).length > 1;
  }

  /** The phases to come after the one going on at a second, in order: the rest of the scene's line, and before it the phase that
   *  waits for this one. A phase in another's own line comes only if the stage's rules begin it, so none is told ahead.
   *  Of a scene that does not go on (`grows`), only those that came. */
  comingAfter(seconds: number, grows: boolean): Phase[] {
    const now = this.phaseAt(seconds)?.phase, line = startOf(this.lines).phases, coming: Phase[] = [];
    if (!now) return coming;
    let place = phasePlace(line, now.kind);
    for (; place?.of; place = phasePlace(line, place.of.kind)) coming.push(place.of);
    if (place) coming.push(...line.slice(line.indexOf(place.phase) + 1));
    return grows ? coming : coming.filter(({ kind }) => this.stretched().some(one => one.kind === kind && one.from > now.from));
  }

  /** Seconds the phase of this kind has left at a second. */
  phaseLeft(kind: string, seconds: number): number | undefined {
    return phaseLeft(this.lines, kind, seconds, this.stretched());
  }

  lineAt(seconds: number): number {
    return lineAt(this.lines, seconds);
  }

  /** Whether a thing entered, changed or left by this line: an act the stage did not refuse. */
  changed(number: number): boolean {
    return this.changing.has(number);
  }

  at(seconds: number): Moment {
    const number = this.lineAt(seconds);
    if (seconds < this.shown) {
      this.viewers = viewing();
      this.taken = -1;
      this.going = [];
    }
    for (let next = this.taken + 1; next <= number; next++) this.take(next, seconds);
    this.taken = Math.max(this.taken, number);
    this.shown = seconds;
    if (this.going.some(one => one.until <= seconds)) this.going = this.going.filter(one => one.until > seconds);
    return { number, things: this.viewers.things, revealed: this.viewers.revealed, going: this.going };
  }

  private take(number: number, seconds: number): void {
    const line = this.lines[number]!, viewers = this.viewers;
    const was = line.type === 'change' ? thingOf(viewers.things, line.thing) : undefined;
    viewers.take(line);
    if (!viewers.sees(line)) return;
    if (line.type === 'change' && was && lastsOf(line) > 0 && line.t + lastsOf(line) > seconds) this.going = [...this.going, { number, line, was, key: keyAfter(was, line), until: line.t + lastsOf(line) }];
    else if (line.type === 'effect' && (!line.thing || thingOf(viewers.things, line.thing)) && line.t + (line.over ?? MOMENT) > seconds) {
      this.going = [...this.going, { number, line, until: line.t + (line.over ?? MOMENT) }];
    }
  }
}
