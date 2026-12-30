// The lens SDK: what an author imports to make a layer of a finished scene. A lens is pure
// computation over the record; what it wants of an AI it asks, one question at a time.

import { memberOf } from '@jacklings/scene';
import type { LensDefinition, LensMade, LensScene, Making } from '@jacklings/host';
import { scriptLines, type ScriptLine } from './script.ts';
import { stageSaid } from './stage.ts';

export { REFUSED, type Answer, type Ask, type LensDefinition, type LensMade, type LensScene, type Making, type Refusal, type Shape, type Use, type Uses } from '@jacklings/host';
export { NO_LOOKS, actOf, effectOf, lookOf, type Looks } from '@jacklings/looks';
export { BLOCK, JACKLING, STAGE, answerOf, causesOf, chatOf, endedOf, heardOf, heldBy, jackling, jacklingsOf, keyOf, lengthOf, lineAt, linesOf, phaseOf, placeKey, scriptOf, stretchesOf, take, thingOf, thingsAfter, thingsOf, titleOf, toldOf, written,
         type Phase, type Stretch, type Act, type Change, type Effect, type Enter, type Exit, type JacklingState, type Line, type Numbered, type Position, type Ref, type Scripted, type Start, type ThingState, type Things, type Think, type Told, type Write } from '@jacklings/record';
export { COMPACTED, memberOf, type About, type Member, type StageShown,
         CAMERA_MOVES, MOST_PARTS, MOST_SPLIT, MOST_WORDS, WORD_EFFECTS, WORD_ROLES, readingSeconds, wordsShown, wordsTimed, MOST_CREDITED, MOST_SOLO, LAPSE, MOST_GIST, MOST_IN_FILM, MOST_SECONDS, MOST_TEASER, MOST_TITLE, READS, VIEWS, beforeLoops, count, layerChecked, cut, filmed, jacklingOf, plain, readIn, reel,
         loops, spoken, voiced, CREDITED, GISTS, SHOTS, clockSaid, directed, filmSaid, gistable, gisted, objections, type FilmChange, type Footage,
         type Behaviour, type Card, type Chapter, type Framing, type OnScreen, type WordEffect, type WordRole, type Credit, type Crew, type Film, type LeftOut, type Mark, type Shot, type Shown, type Shows, type Table, type Take, type Timed, type Voice, type Words } from '@jacklings/scene';
export { ABOUT_SCRIPT, SCRIPT_WORDS, beatsOf, scriptLines, scriptOfBeats, type Beat, type Happened, type ScriptLine, type ScriptedBeat } from './script.ts';
export { readThrough, seamsOf, spineOf, type ReadLine, type SpineLine } from './spine.ts';
export { ABOUT_FOOTAGE, FILM_ANSWER, SHOTS_ANSWER, director, refined, type Cut, type Director } from './directing.ts';
export { LINE_KINDS, RECORD_TOOLS, filtered, recordTools, thingCount, type LineKind, type RecordFilter } from './reading.ts';

export interface Scene extends LensScene {
  called(jackling: number): string;
  /** What its stage says of itself: what it is, how its world works, how a scene ends there, and what to watch for. */
  stageSaid(): string;
  script(): string;
  /** By the numbers of the record's lines; one that says nothing to a reader has none. */
  scriptLines(): ScriptLine[];
}

export interface Reading extends Omit<Making, 'scene'> { scene: Scene }

export interface Lens extends Omit<LensDefinition, 'make'> {
  make(reading: Reading): LensMade | Promise<LensMade>;
}

const read = (scene: LensScene): Scene => ({
  ...scene,
  called: jackling => memberOf(scene.jacklings, jackling).name,
  stageSaid: () => stageSaid(scene.stage),
  script: () => scriptLines(scene).map(line => line.text).join('\n'),
  scriptLines: () => scriptLines(scene),
});

export const lens = (written: Lens): LensDefinition => ({ ...written, make: making => written.make({ ...making, scene: read(making.scene) }) });

/** Texts in parts of at most `most` characters each, joined by `between`. */
export function inParts(texts: readonly string[], most: number, between = '\n'): string[][] {
  const parts: string[][] = [];
  let part: string[] = [], size = 0;
  for (const text of texts) {
    if (part.length && size + text.length > most) {
      parts.push(part);
      part = [];
      size = 0;
    }
    size += (part.length ? between.length : 0) + text.length;
    part.push(text);
  }
  return part.length ? [...parts, part] : parts;
}
