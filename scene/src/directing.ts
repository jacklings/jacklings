// The film language told to a film's maker, and how what it writes becomes a film that plays: the shots and credits
// in plain words, a director's answer mended where it is only careless, what the check against the record would change
// in it said back to it, and a film said shot by shot as it plays. Any lens that directs a film writes only its prompts
// and its own flow.

import type { Looks } from '@jacklings/looks';
import type { Line } from '@jacklings/record';
import { CAMERA_MOVES, LAPSE, MOST_IN_FILM, MOST_SECONDS, MOST_SOLO, MOST_PARTS, MOST_SPLIT, MOST_WORDS, READS, STAYS, VIEWS, WORD_EFFECTS, WORD_ROLES, filmed, readingSeconds, reel, voiced, wordsShown,
         type Film, type Framing, type LeftOut, type Shot, type WordRole } from './film.ts';
import { MOST_GIST, layerChecked } from './layer.ts';
import { aloud, readIn, spoken } from './spoken.ts';
import { count } from './text.ts';

export interface Footage { record: readonly Line[]; looks: Looks }

/** A line of more words than this can get a gist. */
const GIST_FROM = 12;
/** Times the speed it happened at. */
const FASTEST = 60, SLOWEST = 0.2;
/** The shortest take, in seconds. */
const SHORTEST = 1.5;

const listed = (told: Record<string, string>) => Object.entries(told).map(([word, means]) => `"${word}" (${means})`).join(', ');

export const SHOTS = `A film is a JSON object {"title": "...", "story": "...", "shots": [...]}. "title" is the film's name
(at most ${MOST_IN_FILM.title} characters), "story" what it tells in 2 to 4 sentences. The shots play in the order you give them,
whatever their order in the record: you may jump back and forth in time, and show the same lines again.
Lines of the script are pointed at by their numbers in square brackets. The shots:
- {"shot": "take", "from": <line>, "to": <line>, "seconds": <number>, "on": <jackling number>, "close": true,
  "voice": {"step": <line>, "part": "..."}, "words": [...]}: the footage from one line to another, on screen
  for "seconds". The footage plays as fast or slow as that takes: give a quiet hour 5 seconds and it is a
  time-lapse, give 2 seconds of record 6 and it is slow motion, give "from" and "to" the same line and the
  picture stands still. Up to ${LAPSE} times faster than it happened, the viewer sees what is said in speech bubbles
  (and reads about ${READS} words a second: a take that is too short for its words is made longer, so take the
  few lines that matter, not whole conversations); faster, it is only movement. "on" (optional): the camera is on that jackling, with "close": true from near; without
  "on" it shows the jacklings and the stage around them. More for the camera, all optional:
  "with": <jackling number>: a second one in the picture with the one it is "on": two who meet, talk, quarrel.
  "at": [x, y]: a place of the stage, as the script gives it after a line ("at x 3, y -2" is [3, -2]): without "on" the camera is on that place (a
  thing, a place, a piece of work: what the story is about), with "on" it is what that jackling looks at.
  "view": ${listed(VIEWS)}.
  "move": ${listed(CAMERA_MOVES)}.
  "whip": true: the take comes in from the take right before it (not after a card) with a fast, smeared swing of the
  camera instead of a cut. Best between two different jacklings: from one who speaks to the one who answers, a
  sudden turn of attention. Now and then only.
  "split": [{"on": 1, "view": "chase"}, {"on": 2, "with": 1}]: the screen cut into 2 to ${MOST_SPLIT} parts, each its own
  camera ("on", "close", "with", "at", "view", "move" as above), all showing the same lines: two who talk,
  each in a part of its own; one who runs, and what it runs to. Each one's words show in the part that is on it.
  The parts come on one after another in the order you give, the first at once, the last by the middle of the take; the rest is
  black until then. So order them as they should be discovered, and give the take a second or so for each part.
  A split take has no camera of its own, and no "whip", "cover" or "intro". For a moment or two in a film, not more.
  "voice" (optional): a line of the record, a
  THINKS, WRITES, SAYS or ANSWERS line, of any time, with "part" the words of it to show (at most
  ${MOST_IN_FILM.part} characters), copied from that line letter for letter. The words sit at the jackling whose line it is, so
  a take that quotes someone should show them. A thought shows in a cloud: it tells the viewer what nobody said aloud. Do not quote a line the take itself shows being said: it is in a bubble already.
  "words" (optional): your own words over the picture, at most ${MOST_WORDS}, shown one after another in the order you give
  them: [{"role": "caption", "text": "Day two", "at": "centre"}, {"role": "narration", "text": "...", "effect": "fade"},
  {"role": "sequence", "parts": ["...", "..."]}]. The roles: ${Object.entries(WORD_ROLES).map(([role, { tells }]) => `"${role}" (${tells}; at most ${MOST_IN_FILM[role as WordRole]} characters${role === 'sequence' ? ' a part' : ''})`).join(', ')}.
  "effect" (optional), how it comes in: ${listed(WORD_EFFECTS)}. Without, each role comes in its own way (${Object.entries(WORD_ROLES).map(([role, { effect }]) => `${role} ${effect}`).join(', ')}).
  Each text, and each part of a sequence, takes a second and ${READS} words a second to read: a take too short for its
  words is made longer.
  "intro": true (on one take for each jackling the film is about, with "on"): the take that introduces it. Its name
  and its role in the story (see "credits") are shown over it for a few seconds. Take the moment that shows who it is,
  early, before it matters: not just the first time it happens to be in the picture.
  "cover": true (on one take of the whole film): the film's poster, the one picture people see before they play
  it, is taken from the middle of this take, framed as the take is. A picture that makes one want to know more.
- {"shot": "card", "text": "...", "sub": "..."}: your words alone on a dark screen (at most ${MOST_IN_FILM.text} characters, "sub"
  optional, at most ${MOST_IN_FILM.sub}): the title, or a pause in the film. With "chapter": true it opens a part of the film:
  "text" is the part's name (a few words), "sub" one sentence that tells the viewer where the story is now.
A quote that is not in its line letter for letter is dropped.`;

export const CREDITED = `"credits": the jacklings for the film's credits, the most important for its story first (who the film
is about; one who hardly matters may be left out): [{"jackling": <jackling number>, "role": "...", "moment": <line>, "group": "..."}].
"role": who it is in this story, in a few words (at most ${MOST_IN_FILM.role} characters): "the one who shared", "the doubter".
"moment": a line of the record: its picture in the credits is taken there, standing still, from near. The one moment
that shows who it was in this story (the throw, the step back, the last look), not just where it ended up.
"group": only if there are more than ${MOST_SOLO} jacklings: the group it belongs to in the story (at most ${MOST_IN_FILM.group}
characters: "the builders", "those who left"), in the same words for everyone in it.`;

export const GISTS = `Answer with nothing but a JSON object {"gists": {"<line>": "..."}}.
"gists": for every THINKS, WRITES, SAYS, WHISPERS, SHOUTS, ANSWERS and NOTICES line of more than ${GIST_FROM} words, the line in
5 to 8 words (at most ${MOST_GIST} characters): what it comes to, in the jackling's own voice and language, without its
name, keeping the names, numbers and places that matter ("let's share the tower at (3,2)"). Only what the
line says: nothing added, no judgement.`;

/** Seconds it takes to read what is said aloud from one line to another. */
function said({ record: lines, looks }: Footage, from: number, to: number, but?: number): number {
  let seconds = 0;
  for (let number = from; number <= to; number++) if (number !== but) seconds += Math.min(STAYS.most - 1, count(aloud(lines[number], looks)?.text) / READS);
  return seconds && 1 + seconds;
}

/** What became of a director's answer. Of the check: see `LeftOut`. 'seconds': the take runs for `got`, not for `wanted`. */
export type FilmChange = LeftOut | { shot: number; what: 'seconds'; wanted: number; got: number };

const ORDER: FilmChange['what'][] = ['take', 'quote', 'words', 'seconds', 'camera'];

/** A director's answer as a film that plays: checked as every film is, then mended where a director is only careless. A take lasts as long as its words take to read and no longer than its footage bears, one take is the cover and one introduces each jackling. */
export function directed(raw: unknown, scene: Footage): { film: Film; dropped: number; changes: FilmChange[] } {
  const { record: lines, looks } = scene, given = (raw && typeof raw === 'object' ? raw : {}) as { shots?: unknown };
  const asked = (Array.isArray(given.shots) ? given.shots : []) as (Record<string, unknown> | null)[], wanted = new Map<number, number>();
  const span = (from: number, to: number) => lines[to]!.t - lines[from]!.t;
  const timed = asked.map((shot, place) => {
    if (shot?.shot !== 'take' || !Number.isInteger(shot.from) || !Number.isInteger(shot.to) || !lines[shot.from as number] || !lines[shot.to as number]) return shot;
    const seconds = typeof shot.seconds === 'number' && Number.isFinite(shot.seconds) && shot.seconds > 0 ? shot.seconds : span(shot.from as number, shot.to as number);
    wanted.set(place, seconds);
    return { ...shot, seconds: Math.min(Math.max(seconds, 0.001), MOST_SECONDS) };
  });
  const { film, dropped, leftOut } = filmed({ ...given, shots: timed }, lines, looks), changes: FilmChange[] = [...leftOut];
  const gone = new Set(leftOut.filter(left => left.what === 'take').map(left => left.shot)), places = timed.map((_, place) => place).filter(place => !gone.has(place));
  const met = new Set<number>();
  let covered = false;
  const shots = film.shots.map((shot, kept): Shot => {
    if (shot.shot === 'card') return shot;
    const { cover, intro, ...take } = shot, place = places[kept]!, asks = wanted.get(place)!, lasts = span(take.from, take.to);
    const quoted = count(take.voice && voiced(take.voice, lines, looks)) / READS, shown = wordsShown(take.words).reduce((sum, one) => sum + readingSeconds(one.text), 0);
    const lapse = lasts / Math.max(asks, 0.001) > LAPSE;
    const least = Math.max(SHORTEST, lasts / FASTEST, quoted || shown ? Math.max(1 + quoted, shown + quoted) : 0, lapse ? 0 : said(scene, take.from, take.to, take.voice?.step));
    const seconds = Math.round(Math.min(Math.max(least, lasts / SLOWEST, 4), Math.max(least, asks)) * 10) / 10;
    if (Math.abs(seconds - asks) >= 0.1) changes.push({ shot: place, what: 'seconds', wanted: Math.round(asks * 10) / 10, got: seconds });
    const first = !!cover && !covered, introduces = !!intro && !met.has(take.on!);
    covered ||= first;
    if (introduces) met.add(take.on!);
    return { ...take, seconds, ...first && { cover: true as const }, ...introduces && { intro: true as const } };
  });
  changes.sort((one, other) => one.shot - other.shot || ORDER.indexOf(one.what) - ORDER.indexOf(other.what));
  return { film: { ...film, shots }, dropped, changes };
}

/** Whether a line of the record is long enough to get a gist. */
export const gistable = (number: number, { record: lines, looks }: Footage): boolean => count(readIn(lines[number], looks) ?? '') > GIST_FROM;

/** The gists a director was asked for: of lines of the footage that are long. */
export function gisted(raw: unknown, scene: Footage): Record<number, string> {
  const { record: lines, looks } = scene, asked = Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([number]) => gistable(Number(number), scene));
  return layerChecked({ gists: Object.fromEntries(asked) }, lines, looks).shows.gists ?? {};
}

/** A take whose length the check would change by less than this many seconds is let be. */
const NEAR = 1;

/** What the check against the record would change in a cut, said to its director so that it mends it itself. */
export function objections(shots: readonly unknown[], changes: readonly FilmChange[], { record: lines, looks }: Footage): string[] {
  return changes.flatMap(change => {
    const shot = (shots[change.shot] ?? {}) as Record<string, unknown>, at = `Shot ${change.shot}`;
    if (change.what === 'take') return [`${at} is left out: it is no take whose "from" and "to" are lines of the record in their order, and no card with a text.`];
    if (change.what === 'quote') {
      const asked = change.wanted as { step?: unknown; part?: unknown }, line = typeof asked?.step === 'number' ? spoken(lines[asked.step], looks) : null;
      return [line?.text.trim()
        ? `${at}: its quote ${JSON.stringify(String(asked.part ?? ''))} is not in line [${String(asked.step)}] letter for letter, so it is left out and the take plays without words. The line says: ${JSON.stringify(line.text.slice(0, 600))}`
        : `${at}: its quote points at line [${String(asked?.step)}], which is no line someone thought, wrote, said or answered. It is left out. Quote a THINKS, WRITES, SAYS or ANSWERS line.`];
    }
    if (change.what === 'seconds') {
      const { wanted, got } = change;
      if (Math.abs(got - wanted) < NEAR) return [];
      return [got > wanted
        ? `${at}: you gave it ${wanted} seconds, it will play ${got}. A take lasts as long as its words take to read at ${READS} words a second: the quote over it, a second and its reading time for each of its words on screen (each part of a sequence too), and what is said aloud in lines [${String(shot.from)}]–[${String(shot.to)}] (unless the take runs more than ${LAPSE} times faster than it happened: a time-lapse shows no speech). It also lasts at least ${SHORTEST} seconds, and runs at most ${FASTEST} times faster than it happened. Take fewer lines or fewer words, make it a time-lapse, or mean it to last ${got} seconds.`
        : `${at}: you gave it ${wanted} seconds, it will play ${got}: a take cannot run slower than 1/${1 / SLOWEST} of the speed it happened at. Give it ${got} seconds or more lines, or the same line as "from" and "to" for a still picture.`];
    }
    if (change.what === 'words') return [`${at}: its words ${JSON.stringify(change.wanted)} are not all shown as asked. Words on screen are at most ${MOST_WORDS} of ${Object.keys(WORD_ROLES).map(role => `"${role}"`).join(', ')}, each with a "text" (a sequence: 2 to ${MOST_PARTS} "parts" instead), an "effect" of ${Object.keys(WORD_EFFECTS).map(effect => `"${effect}"`).join(', ')} if any, and "at" ("corner" or "centre") only on a caption; longer texts are cut.`];
    return [`${at}: ${JSON.stringify(change.wanted)} cannot be filmed and is left out. "on" and "with" need a jackling of the scene, "close" needs "on" or "at", a view from a jackling itself needs "on", "whip" needs a take right before it, and "split" needs 2 to ${MOST_SPLIT} cameras that can all be filmed, and no camera of the take's own.`];
  });
}

/** Lines of the record told of one take, and characters of them, at most. */
const SHOWN_LINES = 14, SHOWN = 1800;

const cameraSaid = (framing: Framing): string => [framing.on ? `on jackling ${framing.on}` : 'wide', framing.close && 'close', framing.with && `with ${framing.with}`,
  framing.at && `at (${framing.at.join(',')})`, framing.view && `view ${framing.view}`, framing.move && `move ${framing.move}`].filter(Boolean).join(', ');

export const clockSaid = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** The film shot by shot as it plays, in words: each shot's time, its camera, the words over it and, from `script` (the
 *  lines of the record in words, by number), the lines it shows. */
export function filmSaid(film: Film, { record: lines }: Footage, script: ReadonlyMap<number, string>): string {
  const { shots, length } = reel(film, lines);
  return `The film "${film.title ?? ''}" runs ${clockSaid(length)}. Its story, as its editor wrote it: ${film.story ?? ''}\n\n${shots.map((shot, i) => {
    const at = `SHOT ${i} · ${clockSaid(shot.start)}–${clockSaid(shot.end)} (${(shot.end - shot.start).toFixed(1)} s)`;
    if (shot.shot === 'card') return `${at} · CARD${shot.chapter ? ' (chapter)' : ''}: "${shot.text}"${shot.sub ? ` / "${shot.sub}"` : ''}`;
    const span = shot.last - shot.first, speed = span / (shot.end - shot.start);
    const camera = shot.split ? `split in ${shot.split.length}: ${shot.split.map(cameraSaid).join(' | ')}` : [cameraSaid(shot), shot.whip && 'whip'].filter(Boolean).join(', ');
    let footage = '', told = 0;
    for (let number = shot.from; number <= shot.to; number++) {
      const line = script.get(number);
      if (!line) continue;
      if (++told > SHOWN_LINES || footage.length > SHOWN) { footage += '\n    (… more lines)'; break; }
      footage += `\n    ${line.slice(0, 260)}`;
    }
    return `${at} · TAKE lines [${shot.from}]–[${shot.to}], ${span.toFixed(0)} s of the scene${span ? `, ${speed >= 1 ? `${speed.toFixed(1)}× fast` : `${(1 / speed).toFixed(1)}× slow`}` : ', still'} · camera: ${camera}${shot.cover ? ' · the poster' : ''}${shot.intro ? ` · introduces jackling ${shot.on}` : ''}${
      shot.voice ? `\n  QUOTE over it, from line [${shot.voice.step}]: "${shot.voice.part ?? ''}"` : ''}${wordsShown(shot.words).map(one => `\n  ${one.of.role.toUpperCase()} (${one.effect}${one.of.at ? `, ${one.of.at}` : ''}): "${one.text}"`).join('')}\n  It shows:${footage || ' (nothing on record)'}`;
  }).join('\n\n')}`;
}
