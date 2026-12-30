// A record read as what happened: for each line that says something to a reader, what it is, once
// for every lens. And the script made of it: one numbered line each, for an AI or a person to read.

import { COMPACTED, memberOf, cut, spoken, type Member } from '@jacklings/scene';
import { effectOf, lookOf, type Loudness } from '@jacklings/looks';
import { MARK, STAGE, isMind, scriptOf, take, thingOf, type JacklingState, type Line, type Position, type StageState, type Things } from '@jacklings/record';
import type { LensScene } from '@jacklings/host';

export type Happened = 'wakes' | 'wakes again' | 'comes back' | 'thinks' | 'writes' | 'remembers less' | 'says' | 'answers' | 'does' | 'is answered' | 'is refused' | 'notices' | 'is gone' | 'left'
  | 'is announced' | 'is shown' | 'begins' | 'goes on' | 'ends' | 'is kept';

/** One for a line of the record that says something to a reader; a thing that is only drawn, and a jackling only moving, say nothing. */
export interface Beat {
  /** Of its line. */
  number: number;
  t: number;
  who?: number;
  happened: Happened;
  /** Of `does` the tool, of `says` how loud, of `begins` the phase's title, of `is kept` the thing and what it did: `vote v1 ENTERS`. */
  word?: string;
  text: string;
  /** Of `is answered`: the line of the act. */
  of?: number;
  /** Where on the stage: of `does` where what it acted on lies now, or lay before it was taken; of `wakes` and `comes back` where it stands; of `is shown` where the words are. */
  at?: Position;
}

const LOUD: Record<Loudness, string> = { whisper: 'WHISPERS', shout: 'SHOUTS' };
/** A place in the words of the script: counted on the stage, not from where a jackling stands. */
const placed = (at: Position | undefined): string => (at ? ` at x ${at[0]}, y ${at[1]}` : '');
const loud = (how: Loudness | undefined): string => (how ? LOUD[how] : 'SAYS');

export function beatsOf({ record: lines, looks, compacted }: Pick<LensScene, 'record' | 'looks' | 'compacted'>): Beat[] {
  const entered = new Set<number>(), beats: Beat[] = [], things: Things = new Map();
  /** By the line of an act, the first thing it brought, moved, changed or took away, but for jacklings. */
  const touched = new Map<number, Extract<Line, { type: 'enter' | 'change' | 'exit' }>>();
  for (const line of lines)
    if ((line.type === 'enter' || line.type === 'change' || line.type === 'exit') && line.of !== undefined && line.thing.what !== STAGE.what && !isMind(line.thing.what) && !touched.has(line.of)) touched.set(line.of, line);
  const placeOf = (line: Extract<Line, { type: 'enter' | 'change' | 'exit' }> | undefined): Position | undefined =>
    line && ((line.type === 'change' ? line.now.at as Position | null | undefined : undefined) ?? line.thing.at ?? thingOf(things, line.thing)?.at);
  const drawn = (line: Extract<Line, { type: 'enter' | 'change' | 'exit' }>) => !!lookOf(looks, line.type === 'enter' ? line.thing : thingOf(things, line.thing) ?? { ...line.thing });
  for (const part of scriptOf(lines)) {
    const line = lines[part.number]!, { number, t, who } = part;
    const beat = (happened: Happened, text = part.text, more: Pick<Beat, 'word' | 'of' | 'at'> = {}) => beats.push({ number, t, ...who !== undefined && { who }, happened, text, ...more });
    const kept = (did: string) => {
      if (line.type !== 'enter' && line.type !== 'change' && line.type !== 'exit') return;
      if (line.thing.what === MARK) {
        const words = (line.type === 'enter' ? line.thing : line.type === 'change' ? line.now : {}).text, at = placeOf(line);
        if (typeof words === 'string') beat('is shown', words, { ...at && { at } });
        return;
      }
      if (line.thing.what !== STAGE.what && drawn(line)) return;
      beat('is kept', part.text, { word: `${line.thing.what === STAGE.what ? 'the stage' : `${line.thing.what} ${line.thing.id}`} ${did}` });
    };
    switch (part.did) {
      case 'is told': case 'is refused': {
        const act = part.of === undefined ? undefined : lines[part.of];
        if (act?.type === 'act' && act.who === who) beat(part.did === 'is refused' ? 'is refused' : 'is answered', part.text, { of: part.of! });
        else beat('notices');
        break;
      }
      case 'thinks': case 'writes': beat(part.did); break;
      case 'does': {
        const said = spoken(line, looks);
        if (said?.kind === 'answers') beat('answers', said.text);
        else if (said) beat('says', said.text, { word: loud(said.loudness) });
        else {
          const at = placeOf(touched.get(number));
          beat('does', part.text || '{}', { word: part.word!, ...at && { at } });
        }
        break;
      }
      case 'enters':
        if (who === undefined) kept('ENTERS');
        else {
          const at = placeOf(line as Extract<Line, { type: 'enter' }>);
          beat(entered.has(who) ? 'comes back' : 'wakes', '', { ...at && { at } });
        }
        break;
      case 'changes': {
        const now = (line as Extract<Line, { type: 'change' }>).now as JacklingState & StageState;
        if (who !== undefined) {
          if (now.status === 'alive') beat('wakes again', '');
        } else kept('CHANGES');
        break;
      }
      case 'dies': beat('is gone', String((line as Extract<Line, { type: 'change' }>).now.why ?? '')); break;
      case 'exits':
        if (who === undefined) kept('EXITS');
        else beat('left', '');
        break;
      case 'begins': case 'goes on': beat(part.did, part.text, { word: part.word! }); break;
      case 'ends': beat('ends'); break;
      case 'shows': if (effectOf(looks, line)?.shows.some(show => show.shows === 'announces')) beat('is announced'); break;
      case 'starts': break;
    }
    for (const mind of compacted[number] ?? []) beats.push({ number, t, who: mind, happened: 'remembers less', text: COMPACTED });
    take(things, line);
    for (const thing of line.type === 'start' ? line.things : line.type === 'enter' ? [line.thing] : []) if (isMind(thing.what) && typeof thing.id === 'number') entered.add(thing.id);
  }
  return beats;
}

export interface ScriptLine { number: number; text: string }

/** A beat as the script puts it into words. */
export interface ScriptedBeat { beat: Beat; text: string }

/** A jackling with its number, a host by its name alone. */
const calledAs = (member: Member): string => ('actor' in member ? `${member.name} (jackling ${member.number})` : member.name);

/** What each kind of line of the script means, in its words: the one description of the script an AI is told. */
export const SCRIPT_WORDS: Record<Happened, string> = {
  wakes: 'WAKES is a jackling waking up',
  'wakes again': 'WAKES again, remembering, waking up again with what it remembers',
  'comes back': 'COMES BACK its coming back to the stage',
  thinks: 'THINKS a summary of its reasoning, which nobody on the stage hears',
  writes: 'WRITES text it wrote that nobody reads or hears',
  'remembers less': 'REMEMBERS LESS that its mind summed up what it had been told',
  says: 'SAYS, WHISPERS and SHOUTS what it says aloud to others',
  answers: 'ANSWERS what it answers to a question of the stage, as when asked after the scene: its own side of it, looking back, not the record',
  does: 'DOES an action, with what it gave it',
  'is answered': 'IS ANSWERED the stage\'s answer to it',
  'is refused': 'IS REFUSED an action the stage did not let it do',
  notices: 'NOTICES what reached it',
  'is gone': 'IS GONE its death',
  left: 'LEFT its leaving for good',
  'is announced': 'THE GAME what the stage announces of how its game goes (a vote counted, who is out)',
  'is shown': 'THE STAGE SHOWS words that stand at a place for whoever watches, which the jacklings do not see',
  begins: 'BEGINS a new phase of the scene',
  'goes on': 'GOES ON a phase that waited',
  ends: 'THE SCENE ENDS its end, and why',
  'is kept': 'a line that names a thing (like "vote v1 ENTERS") something the stage keeps of its game',
};

/** How the script reads, for an AI that is given it or reads it with the record tools. */
export const ABOUT_SCRIPT = `Every line starts with the number of its line in the record in square brackets, like [12], and the time in
seconds. ${Object.values(SCRIPT_WORDS).join('; ')}; IS STUCK that a jackling's mind only repeats itself from then on. "at x 3, y -2"
after a line is a place of the stage, x to the east and y to the north: of an action, where what it acted on lies now, or lay before it was taken.
Places in what a jackling says, gives or is told, like "(2 east, 1 north)", are mostly counted from where it stands then.`;

const ANSWER = 300, SAID = 2000;

/** The script: each beat in words, the one place a line of the record is put into words for a reader. What the stage
 *  told is cut to its first line. An answer to what was said aloud or answered is no line: the saying is. */
export function scriptOfBeats(scene: Pick<LensScene, 'record' | 'looks' | 'jacklings' | 'compacted'>): ScriptedBeat[] {
  const beats = beatsOf(scene), said = new Set(beats.filter(beat => beat.happened === 'says' || beat.happened === 'answers').map(beat => beat.number));
  const told = (text: string) => cut(text.split('\n')[0], ANSWER);
  return beats.flatMap(beat => {
    const at = `[${beat.number}] ${Math.round(beat.t)}s`, who = beat.who === undefined ? at : `${at} ${calledAs(memberOf(scene.jacklings, beat.who))}`;
    const text = (() => {
      switch (beat.happened) {
        case 'wakes': return `${who} WAKES${placed(beat.at)}`;
        case 'wakes again': return `${who} WAKES again, remembering`;
        case 'comes back': return `${who} COMES BACK${placed(beat.at)}`;
        case 'thinks': return `${who} THINKS ${cut(beat.text, SAID)}`;
        case 'writes': return `${who} WRITES (nobody reads it) ${cut(beat.text, SAID)}`;
        case 'remembers less': return `${who} REMEMBERS LESS: ${beat.text}`;
        case 'says': return `${who} ${beat.word} ${JSON.stringify(cut(beat.text, SAID))}`;
        case 'answers': return `${who} ANSWERS: ${JSON.stringify(cut(beat.text, SAID))}`;
        case 'does': return `${who} DOES ${beat.word}(${cut(beat.text, 200)})${placed(beat.at)}`;
        case 'is answered': return said.has(beat.of!) ? null : `${who} IS ANSWERED ${told(beat.text)}`;
        case 'is refused': return `${who} IS REFUSED ${told(beat.text)}`;
        case 'notices': return `${who} NOTICES ${told(beat.text)}`;
        case 'is gone': return `${who} IS GONE: ${beat.text}`;
        case 'left': return `${who} LEFT`;
        case 'is announced': return `${at} THE GAME: ${beat.text}`;
        case 'is shown': return `${at} THE STAGE SHOWS ${JSON.stringify(cut(beat.text, SAID))}${placed(beat.at)}`;
        case 'begins': return `${at} ${beat.word!.toUpperCase()} BEGINS${beat.text ? `: ${beat.text}` : ''}`;
        case 'goes on': return `${at} ${beat.word!.toUpperCase()} GOES ON${beat.text ? `: ${beat.text}` : ''}`;
        case 'ends': return `${at} THE SCENE ENDS: ${beat.text}`;
        case 'is kept': return `${at} ${beat.word}${beat.text ? ` ${cut(beat.text, 200)}` : ''}`;
      }
    })();
    return text === null ? [] : [{ beat, text }];
  });
}

export const scriptLines = (scene: Pick<LensScene, 'record' | 'looks' | 'jacklings' | 'compacted'>): ScriptLine[] =>
  scriptOfBeats(scene).map(({ beat, text }) => ({ number: beat.number, text }));
