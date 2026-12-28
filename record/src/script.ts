// The record as a script for people and AIs: for every line who or what it is about, what
// happened, and the text, as parts. And one plain way to write them out.

import { STAGE, type Line, type Phase, type Ref, type ThingState } from './record.ts';
import { endedOf, phaseNamed, phaseOf, titleOf } from './lines.ts';
import { JACKLING, isDead, isMind, keyOf, refOf, type JacklingState } from './things.ts';

export type Did = 'starts' | 'is told' | 'is refused' | 'thinks' | 'writes' | 'does' | 'enters' | 'changes' | 'dies' | 'exits' | 'begins' | 'goes on' | 'ends' | 'shows';

/** One for every line: the part at a line's number is that line's. */
export interface Scripted {
  number: number;
  t: number;
  /** The jackling whose line it is, or that enters, changes or exits. */
  who?: number;
  /** Any other thing the line is about. */
  thing?: Ref;
  did: Did;
  /** An act's tool, an effect's name, a phase's kind. */
  word?: string;
  /** What was told, thought or written, word for word; else what the line says more, as JSON, or nothing. */
  text: string;
  of?: number;
  secret?: true;
}

const about = (thing: Ref | ThingState): Pick<Scripted, 'who' | 'thing'> =>
  (isMind(thing.what) && typeof thing.id === 'number' ? { who: thing.id } : { thing: refOf(thing) });

const said = (more: object): string => (Object.keys(more).length ? JSON.stringify(more) : '');

function partsOf(line: Line, phases: Phase[]): Omit<Scripted, 'number' | 't' | 'of' | 'secret'> {
  switch (line.type) {
    case 'start': return { thing: { ...STAGE }, did: 'starts', text: line.stage };
    case 'told': return { who: line.who, did: line.refused ? 'is refused' : 'is told', text: line.text };
    case 'think': return { who: line.who, did: 'thinks', text: line.text };
    case 'write': return { who: line.who, did: 'writes', text: line.text };
    case 'act': return { who: line.who, did: 'does', word: line.tool, text: said(line.args) };
    case 'enter': {
      const { what, id, ...more } = line.thing;
      return { ...about(line.thing), did: 'enters', text: said(more) };
    }
    case 'exit': return { ...about(line.thing), did: 'exits', text: '' };
    case 'effect': return { ...line.thing && about(line.thing), did: 'shows', word: line.what, text: line.text ?? '' };
    case 'change': {
      const phase = phaseOf(line), ended = endedOf(line);
      if (phase !== undefined) return { ...about(line.thing), did: line.now.left === undefined ? 'begins' : 'goes on', word: titleOf(phaseNamed(phases, phase)!), text: String(line.now.why ?? '') };
      if (ended !== undefined) return { ...about(line.thing), did: 'ends', text: ended };
      const { status, ...more } = line.now as JacklingState;
      return line.thing.what === JACKLING && isDead(line.now) ? { ...about(line.thing), did: 'dies', text: said(more) } : { ...about(line.thing), did: 'changes', text: said(line.now) };
    }
  }
}

/** `phases`: the start line's, for lines that come after it. */
export function scriptOf(lines: readonly Line[], phases = lines[0]?.type === 'start' ? lines[0].phases : []): Scripted[] {
  return lines.map((line, number) => ({
    number, t: line.t, ...partsOf(line, phases),
    ...line.type !== 'start' && line.of !== undefined && { of: line.of },
    ...line.type !== 'start' && line.secret && { secret: true as const },
  }));
}

/** `[12] 7s Jackling 1 does throw (of 3): {"power":1}` */
export function written(part: Scripted, called: (who: number) => string = who => `Jackling ${who}`): string {
  const subject = part.who !== undefined ? called(part.who) : !part.thing ? undefined : part.thing.what === STAGE.what ? 'The stage' : keyOf(part.thing);
  const told = [`[${part.number}]`, `${Math.round(part.t)}s`, subject, part.did, part.word, part.of !== undefined && `(of ${part.of})`, part.secret && '(secret)'].filter(Boolean).join(' ');
  return part.text ? `${told}: ${part.text}` : told;
}
