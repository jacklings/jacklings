// The script as a reader goes through it, and its spine: the lines that carry the story, in the script's words, each
// by the number of its line in the record, and what happened between them in short notes. And its seams: where a
// scene may be cut without cutting a talk. All follow from the record alone, the same for every lens, and are never kept.

import { cut, loops, memberOf, spoken } from '@jacklings/scene';
import type { Line } from '@jacklings/record';
import type { LensScene } from '@jacklings/host';
import { scriptOfBeats, type Beat, type Happened } from './script.ts';

/** `number`: its line in the record; a note runs `to` the last line it sums up. */
export interface SpineLine { number: number; to?: number; text: string }

type Read = Pick<LensScene, 'record' | 'looks' | 'compacted' | 'jacklings'>;

/** A line of the script as a reader goes through it, and whose it is; one without a beat is the reader's own, where a
 *  jackling got stuck. */
export interface ReadLine { number: number; text: string; who?: number; beat?: Beat }

const NOTICED = 80, ARGS = 40;

const STORY: readonly Happened[] = ['says', 'answers', 'writes', 'thinks', 'wakes', 'wakes again', 'comes back', 'left', 'is gone', 'begins', 'goes on', 'ends', 'is announced', 'is shown', 'is kept'];
const SPOKEN: readonly Happened[] = ['says', 'answers'];
const TURN: readonly Happened[] = ['says', 'answers', 'does', 'writes', 'thinks'];

/** A line told because of something said aloud: the saying is the story, not each hearing of it. */
const ofSaying = (beat: Beat, { record, looks }: Pick<Read, 'record' | 'looks'>): boolean => {
  const line = record[beat.number] as Line, cause = line.type === 'told' && line.of !== undefined ? record[line.of] : undefined;
  return !!cause && !!spoken(cause, looks);
};

/** The script as a reader goes through it, in its words: what a jackling heard another say is in the saying, and of a
 *  jackling that got stuck one line where it began, and then only its end. */
export function readThrough(scene: Read): ReadLine[] {
  const stuck = loops(scene.record);
  return scriptOfBeats(scene).flatMap(({ beat, text }): ReadLine[] => {
    const since = beat.who === undefined ? undefined : stuck.get(beat.who);
    if (since && beat.number === since.line) {
      return [{ number: beat.number, who: beat.who!, text: `[${beat.number}] ${Math.round(beat.t)}s ${memberOf(scene.jacklings, beat.who!).name} IS STUCK: from here on it only writes ${JSON.stringify(cut(since.why, NOTICED))} again and again, and does nothing.` }];
    }
    if (since && beat.number > since.line && beat.happened !== 'is gone' && beat.happened !== 'left') return [];
    return ofSaying(beat, scene) ? [] : [{ number: beat.number, text, ...beat.who !== undefined && { who: beat.who }, beat }];
  });
}

/** Consecutive acts of one tool once, with how often. */
function noted(beats: readonly Beat[], scene: Read): string {
  const items: { key: string; text: string; times: number }[] = [], told = new Set<string>();
  for (const beat of beats) {
    const line = scene.record[beat.number] as Line;
    if (beat.happened === 'does' && line.type === 'act') {
      const last = items.at(-1);
      if (last?.key === line.tool) { last.times++; continue; }
      const args = JSON.stringify(line.args ?? {});
      items.push({ key: line.tool, text: args === '{}' ? line.tool : `${line.tool} ${cut(args, ARGS)}`, times: 1 });
    } else if (beat.happened === 'is refused') items.push({ key: '', text: `refused: ${cut(beat.text.split('\n')[0], NOTICED)}`, times: 1 });
    else if (beat.happened === 'notices') {
      const first = beat.text.split('\n')[0]!, same = first.replace(/[-\d]+/g, '#');
      if (!told.has(same)) items.push({ key: '', text: `told "${cut(first, NOTICED)}"`, times: 1 });
      told.add(same);
    }
  }
  return items.map(item => (item.times > 1 ? `${item.key} ×${item.times}` : item.text)).join('; ');
}

/** The lines of the script that carry the story: what is said, written and thought, who comes and goes, the phases,
 *  what the stage announces and keeps, and where a jackling got stuck. What a jackling did and was told in between is
 *  one note, before its next line of the story. */
export function spineOf(scene: Read): SpineLine[] {
  const spine: SpineLine[] = [], between = new Map<number, Beat[]>();
  const flush = (who: number) => {
    const done = between.get(who) ?? [], text = noted(done, scene), from = done[0]?.number, to = done.at(-1)?.number;
    between.delete(who);
    if (text) spine.push({ number: from!, to: to!, text: `[${from === to ? from : `${from}–${to}`}] ${memberOf(scene.jacklings, who).name}: ${text}` });
  };
  for (const { number, text, beat } of readThrough(scene)) {
    if (beat && !STORY.includes(beat.happened)) {
      if (beat.who !== undefined) between.set(beat.who, [...between.get(beat.who) ?? [], beat]);
      continue;
    }
    if (beat?.who !== undefined) flush(beat.who);
    if (beat?.happened === 'begins' || beat?.happened === 'ends') for (const one of [...between.keys()]) flush(one);
    spine.push({ number, text });
  }
  for (const one of [...between.keys()]) flush(one);
  return spine;
}

/** Where a scene may be cut, as the lines of its spine that may begin a stretch: where a phase begins, and after a
 *  talk, at the next line of the spine once every jackling there has had a turn since the last thing said aloud and
 *  said nothing. A jackling is there from waking
 *  until it leaves, is gone or gets stuck. In order, each once. */
export function seamsOf(scene: Read): number[] {
  const stuck = loops(scene.record), seams: number[] = [], there = new Set<number>();
  let waiting: Set<number> | null = null, open = false;
  const seam = (number: number) => {
    if (seams.at(-1) !== number && number > 0) seams.push(number);
  };
  for (const { number, beat } of readThrough(scene)) {
    for (const [who, since] of stuck) if (since.line <= number) { there.delete(who); waiting?.delete(who); }
    if (open && (!beat || STORY.includes(beat.happened))) {
      if (beat?.happened !== 'begins') seam(number);
      open = false;
    }
    if (!beat) continue;
    if (beat.happened === 'begins') { seam(number); waiting = null; continue; }
    const who = beat.who;
    if (who === undefined) continue;
    if (beat.happened === 'wakes' || beat.happened === 'comes back') there.add(who);
    if (beat.happened === 'left' || beat.happened === 'is gone') { there.delete(who); waiting?.delete(who); }
    if (SPOKEN.includes(beat.happened)) waiting = new Set(there);
    else if (TURN.includes(beat.happened)) waiting?.delete(who);
    if (waiting && !waiting.size) { waiting = null; open = true; }
  }
  return seams;
}
