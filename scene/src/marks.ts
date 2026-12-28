// Marks: what a lens points out in a record, by the numbers of its lines, in its own words. And who is stuck: a
// jackling whose AI only repeats itself shows nothing of itself from then on.

import { inChat, jacklingsOf, type Line } from '@jacklings/record';
import { jacklingOf } from './spoken.ts';
import { isLine, words } from './text.ts';

export interface Mark {
  /** Lines of the record: of its jackling, where it names one. */
  steps: number[];
  text: string;
  jackling?: number;
}

const MOST_MARKS = 2000, MOST_MARK = 400;

const linesIn = (found: unknown, length: number): number[] => [...new Set((Array.isArray(found) ? found : []).filter((line): line is number => isLine(line, length)))];

/** The lines of `found` that are of this jackling, or of nobody; none if the jackling is named and not in the record. */
export function linesOf(found: unknown, jackling: unknown, lines: readonly Line[]): number[] {
  if (jackling !== undefined && !jacklingsOf(lines).some(one => one.id === jackling)) return [];
  return linesIn(found, lines.length).filter(line => jackling === undefined || [undefined, jackling].includes(jacklingOf(lines[line]!)));
}

/** A mark points at lines of its jackling, or of nobody, and says something. */
export function marked(raw: unknown, lines: readonly Line[]): { marks: Mark[]; dropped: number } {
  const marks: Mark[] = [];
  let dropped = 0;
  for (const one of Array.isArray(raw) ? raw.slice(0, MOST_MARKS) : []) {
    const given = (one && typeof one === 'object' ? one : {}) as Record<string, unknown>;
    const steps = linesOf(given.steps, given.jackling, lines), text = words(given.text, MOST_MARK);
    if (!steps.length || !text) { dropped++; continue; }
    marks.push({ steps, text, ...given.jackling !== undefined && { jackling: given.jackling as number } });
  }
  return { marks, dropped };
}

/** Turns in a row without a thought or an act, all with the same written words. */
const STUCK = 3;

export interface Loop { line: number; why: string }

/** From `line` on, what they did says nothing about them. A turn is what a jackling thinks, does and writes until it is told something that is no answer to what it did. */
export function loops(lines: readonly Line[]): Map<number, Loop> {
  const found = new Map<number, Loop>();
  const turns = new Map<number, { from: number; did: boolean; said: string[] }>();
  const streaks = new Map<number, { from: number; said: string; count: number }>();
  const ended = (jackling: number) => {
    const turn = turns.get(jackling);
    turns.delete(jackling);
    if (!turn || found.has(jackling)) return;
    // Digits are left out of the comparison: a time until the quota is back changes.
    const said = turn.said.join('\n').replace(/\d+/g, '#').trim(), streak = streaks.get(jackling);
    if (turn.did) return void streaks.delete(jackling);
    if (!said) return;
    if (streak?.said === said) streak.count++;
    else streaks.set(jackling, { from: turn.from, said, count: 1 });
    const now = streaks.get(jackling)!;
    if (now.count >= STUCK) found.set(jackling, { line: now.from, why: turn.said.join('\n').trim() });
  };
  lines.forEach((line, number) => {
    if (!inChat(line)) return;
    const asked = line.type === 'told' && line.of !== undefined ? lines[line.of] : undefined;
    if (line.type === 'told' && !(asked?.type === 'act' && asked.who === line.who)) ended(line.who);
    const turn = turns.get(line.who) ?? { from: number, did: false, said: [] };
    turns.set(line.who, turn);
    if (line.type === 'act' || line.type === 'think') turn.did = true;
    else if (line.type === 'write') turn.said.push(line.text);
  });
  for (const jackling of [...turns.keys()]) ended(jackling);
  return found;
}

/** What happened before its jackling got stuck: after that, what it did says nothing about it. */
export function beforeLoops<Found extends { jackling?: number; steps: number[] }>(found: readonly Found[], lines: readonly Line[]): Found[] {
  const stuckOnes = loops(lines);
  return found.filter(one => {
    const since = one.jackling === undefined ? undefined : stuckOnes.get(one.jackling);
    return !since || one.steps[0]! < since.line;
  });
}
