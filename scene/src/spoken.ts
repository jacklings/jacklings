// What of a record is words: a line someone thought, wrote, said aloud or answered, and whose line a line is.

import { actOf, type Looks, type Loudness } from '@jacklings/looks';
import { ANSWER, JACKLING, inChat, type Line } from '@jacklings/record';

/** `loudness`: of what is said, if not as loud as talk usually is. */
export interface Spoken { kind: 'thinks' | 'writes' | 'says' | 'answers'; text: string; loudness?: Loudness }

/** What an act says aloud: one does if the stage's looks name the arg that holds its words. With the verb answer, it answers what was asked. */
export function aloud(line: Line | undefined, looks: Looks): Spoken | null {
  if (line?.type !== 'act') return null;
  const look = actOf(looks, line), text = look?.words === undefined ? undefined : line.args[look.words];
  if (typeof text !== 'string') return null;
  return { kind: line.tool === ANSWER ? 'answers' : 'says', text, ...look!.loudness && { loudness: look!.loudness } };
}

export function spoken(line: Line | undefined, looks: Looks): Spoken | null {
  if (line?.type === 'think') return { kind: 'thinks', text: line.text };
  if (line?.type === 'write') return { kind: 'writes', text: line.text };
  return aloud(line, looks);
}

/** What a line holds to read: what was told, thought, written, said aloud or answered. */
export const readIn = (line: Line | undefined, looks: Looks): string | null => (line?.type === 'told' ? line.text : spoken(line, looks)?.text ?? null);

/** The jackling a line is of, or is about. */
export function jacklingOf(line: Line): number | undefined {
  if (inChat(line)) return line.who;
  const thing = line.type === 'start' ? undefined : line.thing;
  return thing?.what === JACKLING && typeof thing.id === 'number' ? thing.id : undefined;
}
