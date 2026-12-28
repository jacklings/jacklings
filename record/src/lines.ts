// Reading a record by its lines: one jackling's chat, the lines a line caused, the causes of a line,
// where a moment is in it, and its phases. A line's number is its place in the record.

import { HOST } from './things.ts';
import { STAGE, phasePlace, type Act, type Change, type Line, type Phase, type Start, type Think, type Told, type Write } from './record.ts';

export interface Numbered<Of extends Line = Line> { number: number; line: Of }

export type ChatLine = Told | Think | Write | Act;

const numbered = <Of extends Line>(lines: readonly Line[], is: (line: Line, number: number) => line is Of, from = 0): Numbered<Of>[] => {
  const found: Numbered<Of>[] = [];
  for (let number = from; number < lines.length; number++) {
    const line = lines[number]!;
    if (is(line, number)) found.push({ number, line });
  }
  return found;
};

/** A line of a jackling's chat: told it, or thought, written or done by it. */
export const inChat = (line: Line): line is ChatLine => line.type === 'told' || line.type === 'think' || line.type === 'write' || line.type === 'act';

export const chatOf = (lines: readonly Line[], who: number): Numbered<ChatLine>[] =>
  numbered(lines, (line): line is ChatLine => inChat(line) && line.who === who);

const causeOf = (line: Line | undefined): number | undefined => (line && line.type !== 'start' ? line.of : undefined);

/** The lines a line caused itself, not what those caused. */
export const linesOf = (lines: readonly Line[], cause: number): Numbered[] =>
  numbered(lines, (line): line is Line => causeOf(line) === cause, cause + 1);

/** Whom a line reached, and what each read. */
export const toldOf = (lines: readonly Line[], cause: number): Numbered<Told>[] =>
  numbered(lines, (line): line is Told => line.type === 'told' && line.of === cause, cause + 1);

/** Whom an act reached besides the jackling that did it: who heard what was said. */
export function heardOf(lines: readonly Line[], act: number): Numbered<Told>[] {
  const said = lines[act];
  return said?.type === 'act' ? toldOf(lines, act).filter(told => told.line.who !== said.who) : [];
}

/** The last its own jackling was told of an act: what the act did to it on the way comes before. */
export function answerOf(lines: readonly Line[], act: number): Numbered<Told> | undefined {
  const asked = lines[act];
  return asked?.type === 'act' ? toldOf(lines, act).findLast(told => told.line.who === asked.who) : undefined;
}

/** From the line that caused it back to the root, which has no cause. In a record nobody checked, a cause that is not earlier ends it. */
export function causesOf(lines: readonly Line[], number: number): number[] {
  const causes: number[] = [];
  for (let cause = causeOf(lines[number]); cause !== undefined && cause < (causes.at(-1) ?? number); cause = causeOf(lines[cause])) causes.push(cause);
  return causes;
}

/** A checked record's first line is its start. */
export const startOf = (lines: readonly Line[]): Start => lines[0] as Start;

/** Seconds. */
export const lengthOf = (lines: readonly Line[]): number => lines.at(-1)?.t ?? 0;

/** The last line that has happened by then; -1 before the first. */
export function lineAt(lines: readonly Line[], seconds: number): number {
  let low = 0, high = lines.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (lines[middle]!.t <= seconds) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** The kind of the phase that goes on from this line, if it begins one or one goes on again. */
export function phaseOf(line: Line): string | undefined {
  return line.type === 'change' && line.thing.what === STAGE.what && typeof line.now.phase === 'string' ? line.now.phase : undefined;
}

/** What its jackling was asked, for an answer: the last it was told, before it, of an act of a host, as a host speaks to it. None, if no host spoke to it. */
export function askedOf(lines: readonly Line[], act: number): Numbered<Told> | undefined {
  const answer = lines[act];
  if (answer?.type !== 'act') return undefined;
  const hosts = new Set(lines.slice(0, act).flatMap(line => (line.type === 'enter' && line.thing.what === HOST ? [line.thing.id] : [])));
  for (let number = act - 1; number >= 0; number--) {
    const line = lines[number]!, cause = line.type === 'told' && line.who === answer.who && line.of !== undefined ? lines[line.of] : undefined;
    if (line.type === 'told' && cause?.type === 'act' && hosts.has(cause.who)) return { number, line };
  }
  return undefined;
}

/** Of the start line's phases, the one of this kind. */
export const phaseNamed = (phases: readonly Phase[], kind: string): Phase | undefined => phasePlace(phases, kind)?.phase;

/** How the scene came out, if this line says it ended. */
export function endedOf(line: Line): string | undefined {
  return line.type === 'change' && line.thing.what === STAGE.what && typeof line.now.ended === 'string' ? line.now.ended : undefined;
}

export const titleOf = (phase: Phase): string => phase.title ?? phase.kind;

/** A phase as it went: its lines from the one that began it, or from which it went on, to the next phase's. `left`: the seconds it had left then, if it went on. */
export interface Stretch extends Phase { from: number; to: number; left?: number }

export function stretchesOf(lines: readonly Line[]): Stretch[] {
  const phases = lines.length ? startOf(lines).phases : [], begins = numbered(lines, (line): line is Change => phaseOf(line) !== undefined);
  return begins.map(({ number, line }, at) => {
    const left = line.now.left;
    return { ...phaseNamed(phases, phaseOf(line)!)!, from: number, to: begins[at + 1]?.number ?? lines.length, ...typeof left === 'number' && { left } };
  });
}

/** Seconds the phase of this kind has left at a second of the scene: before it began, its most; while it runs, fewer each second; while it waits, and after it ended, what it had then.
 * Never more than the scene has left. */
export function phaseLeft(lines: readonly Line[], kind: string, seconds: number, stretches = stretchesOf(lines)): number | undefined {
  const phase = lines.length ? phaseNamed(startOf(lines).phases, kind) : undefined;
  if (!phase) return undefined;
  const ran = stretches.findLast(stretch => stretch.kind === kind && lines[stretch.from]!.t <= seconds);
  const last = lines.at(-1)!, until = ran && ran.to < lines.length ? lines[ran.to]!.t : endedOf(last) === undefined ? Infinity : last.t;
  const at = Math.min(seconds, until), scene = startOf(lines).minutes * 60 - at;
  if (!ran) return Math.max(0, Math.min(phase.most ?? Infinity, scene));
  return Math.max(0, Math.min((ran.left ?? ran.most ?? Infinity) - (at - lines[ran.from]!.t), scene));
}

