// A scene told as a film: a list of shots with an order and a length of their own. A film can only
// show what is on record, so anyone can check it against its record, without an AI (see `filmed`).

import type { Looks } from '@jacklings/looks';
import { figuresOf, stretchesOf, type Line } from '@jacklings/record';
import { spoken } from './spoken.ts';
import { count, isLine, plain, words } from './text.ts';

/** `step`: the line of the record to show. `part`: the words of it, exactly as they are in the record. */
export interface Voice { step: number; part?: string }

/** The one list of the camera's views and moves: what a film's maker is told, what a film may hold and what a player films. */
export const VIEWS = {
  shoulder: 'from behind the jackling "on", over its shoulder, toward "with" or "at" if given: a talk, an approach',
  low: 'from the ground, looking up: someone stands big, or alone',
  top: 'from straight above, like a map: for time-lapses and for who is where',
  flight: 'for a take in which the jackling "on" throws something (not a "slid" flight: that is a block pushed): the camera goes with the thing through the air and stays on where it lands; show it slowed, with 4 seconds or more for the second or two around the throw',
  askew: 'from the side, with the picture tipped: something is wrong, unease, a world out of balance',
  eyes: 'through the eyes of the jackling "on", toward "with" or "at" if given: what it sees, the moment it sees it',
  chase: 'close behind the jackling "on", low, going where it goes: a run, a hunt, a race against time',
} as const;
export const CAMERA_MOVES = {
  in: 'the camera comes closer while the take lasts: a decision, a realisation',
  out: 'it pulls back: to show someone is alone, or what they made',
  around: 'it circles slowly around what the take is on, one jackling with "on": a portrait, a quiet moment, an ending; the longer the take, the further round (all the way in about 20 seconds)',
  widen: 'the camera rushes toward what the take is on while it sees wider, so that stays the same size and the world behind it falls away (a dolly zoom); best with "on": a sudden shock, the ground giving way',
  narrow: 'the camera pulls back while it sees narrower, so what the take is on stays the same size and the world behind it closes in on it (a dolly zoom); best with "on": dread, being cornered, something coming',
  rise: 'it starts low and near and rises high above, looking down: to show the place and what they made, an ending',
  shake: 'held by hand, restless, with any view (also "shoulder"): chaos, a quarrel, panic, a chase',
  crash: 'a sudden fast zoom onto what the take is on, as it begins: a shock, a discovery, a punchline',
} as const;
export type CameraView = keyof typeof VIEWS;
export type CameraMove = keyof typeof CAMERA_MOVES;

/** The one list of the roles words on screen play, and of how they come in: what a film's maker is told, what a film
 *  may hold and what a player shows. Each role's `effect` is how it comes in when the film says nothing of it. */
export const WORD_ROLES = {
  caption: { tells: 'big words over the picture, nothing darkened behind them: where and when we are; "at": "corner" (as it is without) or "centre"', effect: 'fade' },
  narration: { tells: 'your own voice as the narrator, large in the lower part of the picture: what the pictures cannot say', effect: 'fade' },
  sequence: { tells: 'a longer sentence cut into "parts" (2 to 6), shown one after another, so the viewer reads it part by part: what the picture cannot show, told before it is needed', effect: 'type' },
  headline: { tells: 'a few words, large over the middle of the picture, for the few moments the film turns on: a result, a twist, a count ("Two left.", "The wrong one is out.")', effect: 'zoom' },
} as const;
export const WORD_EFFECTS = {
  fade: 'it fades in, calm: most of the time',
  type: 'it is typed letter by letter, like a report or a log: times, places, facts',
  zoom: 'it grows in from small: a reveal, a thought that lands',
  punch: 'it slams in hard, all at once: a shock, a blow, a count',
  crawl: 'it tilts back and slowly crawls away into the distance: a long story told up front, a legend, an ending',
} as const;
export type WordRole = keyof typeof WORD_ROLES;
export type WordEffect = keyof typeof WORD_EFFECTS;

/** Words on screen: `text`, or of a sequence its `parts`; a caption is `at` a corner unless it is in the centre. */
export interface OnScreen { role: WordRole; text?: string; parts?: string[]; effect?: WordEffect; at?: 'corner' | 'centre' }

/** Words on screen a take holds at most, and parts a sequence has at most. */
export const MOST_WORDS = 4, MOST_PARTS = 6;

/** The views filmed from a jackling itself: they need one to be `on`. */
const ITSELF: Record<CameraView, boolean> = { shoulder: true, low: false, top: false, flight: false, askew: false, eyes: true, chase: true };
export const fromItself = (view: CameraView | undefined): boolean => view !== undefined && ITSELF[view];

/** What one camera is on, and how it films it. */
export interface Framing {
  /** The jackling the camera is on. */
  on?: number; close?: true;
  /** A second jackling in the picture. */
  with?: number;
  /** A place of the stage it is on instead, or that the jackling looks at. */
  at?: [x: number, y: number];
  view?: CameraView;
  move?: CameraMove;
}

export interface Camera extends Framing {
  /** It comes in from the take before it with a fast swing of the camera, not a cut. */
  whip?: true;
}

/** Cameras of a split take, at most. */
export const MOST_SPLIT = 4;

export interface Card {
  shot: 'card';
  text: string;
  sub?: string;
  /** It opens a part of the film: `text` is the part's name, `sub` what it tells. */
  chapter?: true;
}

export interface Take extends Camera {
  shot: 'take';
  /** Lines of the record, on screen for `seconds`. */
  from: number; to: number; seconds: number;
  /** Instead of its own camera, 2 to MOST_SPLIT, each in its part of the screen; the parts come on one after another, in their order. */
  split?: Framing[];
  voice?: Voice;
  /** The maker's words over it, one after another. */
  words?: OnScreen[];
  cover?: true;
  intro?: true;
}

export type Shot = Card | Take;

/** `moment`: the line its picture is taken at. `did`: what it did, in a few words each. */
export interface Credit { jackling: number; role?: string; group?: string; moment?: number; did?: string[] }

/** A line of the credits after the jacklings: what was done, and by whom. */
export interface Crew { what: string; who: string }

export interface Film { title?: string; story?: string; shots: Shot[]; credits?: Credit[]; crew?: Crew[] }

export const MOST_TITLE = 80;
export const MOST_SHOTS = 400;
/** Seconds a take is on screen at most. */
export const MOST_SECONDS = 3600;
/** Characters. */
export const MOST_IN_FILM = { text: 80, sub: 160, caption: 80, narration: 200, sequence: 80, headline: 60, part: 320, title: MOST_TITLE, story: 800, role: 60, group: 40, did: 60, crew: 80 };
/** Of each credit, what it did; of the crew, its lines. */
export const MOST_CREDITED = { did: 4, crew: 6 };
/** Up to this many jacklings are credited one by one at the end of a film; more in their groups. */
export const MOST_SOLO = 4;
/** Faster than this many times the speed it happened at, a take is a time-lapse: what is said is not shown. */
export const LAPSE = 4;
/** Words a viewer reads per second. */
export const READS = 3;

export function voiced(voice: Voice, lines: readonly Line[], looks: Looks): string {
  const text = plain(spoken(lines[voice.step], looks)?.text ?? '');
  return voice.part ?? (text.length > MOST_IN_FILM.part ? `${text.slice(0, MOST_IN_FILM.part)} …` : text);
}

/** 'take': the shot is left out, it is no card and points outside the record. 'quote': its voice is left out, it is not in its line. 'camera': `wanted` cannot be filmed. 'words': `wanted` cannot be shown as it is. */
export interface LeftOut { shot: number; what: 'take' | 'quote' | 'camera' | 'words'; wanted?: unknown }

/** The words on screen as far as they can be shown: a role, its text or 2 to MOST_PARTS parts, an effect and a place it knows. */
function onScreen(raw: unknown): { shown?: OnScreen; whole: boolean } {
  const asked = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, role = asked.role;
  if (typeof role !== 'string' || !Object.hasOwn(WORD_ROLES, role)) return { whole: false };
  const most = MOST_IN_FILM[role as WordRole], parts = role === 'sequence' && Array.isArray(asked.parts) ? asked.parts.slice(0, MOST_PARTS).flatMap(part => words(part, most) ?? []) : [];
  const text = role === 'sequence' ? undefined : words(asked.text, most);
  if (role === 'sequence' ? parts.length < 2 : !text) return { whole: false };
  const effect = typeof asked.effect === 'string' && Object.hasOwn(WORD_EFFECTS, asked.effect) ? asked.effect as WordEffect : undefined;
  const at = role === 'caption' && (asked.at === 'corner' || asked.at === 'centre') ? asked.at : undefined;
  const given = role === 'sequence' ? asked.parts as unknown[] : [asked.text], uncut = given.every(one => typeof one === 'string' && one.trim().length <= most);
  const whole = uncut && (asked.effect === undefined || !!effect) && (asked.at === undefined || !!at) && (role === 'sequence' ? parts.length === given.length : asked.parts === undefined);
  return { shown: { role: role as WordRole, ...text && { text }, ...parts.length && { parts }, ...effect && { effect }, ...at && { at } }, whole };
}

/** Seconds a text on screen takes to read. */
export const readingSeconds = (text: string | undefined): number => 1 + count(text) / READS;

/** Seconds what is said aloud stays on the picture at least and at most; between, as long as it takes to read. */
export const STAYS = { least: 6, most: 60 };

/** A take's words, in the order they show: each text, and each part of a sequence, with how it comes in. */
export const wordsShown = (shown: readonly OnScreen[] = []): { of: OnScreen; text: string; effect: WordEffect }[] =>
  shown.flatMap(one => (one.parts ?? [one.text ?? '']).map(text => ({ of: one, text, effect: one.effect ?? WORD_ROLES[one.role].effect })));

/** When each of a take's words shows in a take of `seconds`: one after another, each a share of it by how long it takes
 *  to read; the last stays to the end. */
export function wordsTimed(shown: readonly OnScreen[] | undefined, seconds: number): { of: OnScreen; text: string; effect: WordEffect; from: number; to: number }[] {
  const all = wordsShown(shown), needs = all.reduce((sum, one) => sum + readingSeconds(one.text), 0);
  let from = 0;
  return all.map((one, i) => {
    const to = i === all.length - 1 ? seconds : from + seconds * readingSeconds(one.text) / needs, timed = { ...one, from, to };
    from = to;
    return timed;
  });
}


const FRAMING = ['on', 'close', 'with', 'at', 'view', 'move'] as const satisfies readonly (keyof Framing)[];
const CAMERA = [...FRAMING, 'whip', 'split'] as const;

/** What of a camera can be filmed: "on" and "with" jacklings of the scene, "close" with something to be close to, a view from a jackling itself with one. */
function framingOf(asked: Record<string, unknown>, jacklings: ReadonlySet<unknown>): Framing {
  const on = jacklings.has(asked.on);
  const at = Array.isArray(asked.at) && asked.at.length === 2 && asked.at.every(one => typeof one === 'number' && Number.isFinite(one) && Math.abs(one) < 10_000) ? asked.at as [number, number] : undefined;
  const view = typeof asked.view === 'string' && Object.hasOwn(VIEWS, asked.view) ? asked.view as CameraView : undefined;
  const move = typeof asked.move === 'string' && Object.hasOwn(CAMERA_MOVES, asked.move) ? asked.move as CameraMove : undefined;
  return { ...on && { on: asked.on as number }, ...(on || at) && asked.close === true && { close: true as const },
           ...on && jacklings.has(asked.with) && asked.with !== asked.on && { with: asked.with as number }, ...at && { at },
           ...view && (on || !fromItself(view)) && { view }, ...move && { move } };
}

/** The film as far as it is one of this record: a take's lines are of one phase, in their order; its words are in their lines; its camera can be filmed. What is not is left out and named, nothing is mended. */
export function filmed(raw: unknown, lines: readonly Line[], looks: Looks): { film: Film; dropped: number; leftOut: LeftOut[] } {
  const given = raw as { shots?: unknown; title?: unknown; story?: unknown; credits?: unknown; crew?: unknown } | null, shots: Shot[] = [], leftOut: LeftOut[] = [];
  const jacklings = new Set<unknown>(figuresOf(lines).map(jackling => jackling.id)), stretches = stretchesOf(lines);
  const stretchOf = (number: unknown) => (isLine(number, lines.length) ? stretches.find(stretch => number >= stretch.from && number < stretch.to) : undefined);
  for (const [place, one] of (Array.isArray(given?.shots) ? given.shots.slice(0, MOST_SHOTS) : []).entries()) {
    const shot = one as Record<string, unknown>;
    if (shot?.shot === 'card' && words(shot.text, MOST_IN_FILM.text)) {
      const sub = words(shot.sub, MOST_IN_FILM.sub);
      shots.push({ shot: 'card', text: words(shot.text, MOST_IN_FILM.text)!, ...sub && { sub }, ...shot.chapter === true && { chapter: true as const } });
      continue;
    }
    const lasts = typeof shot?.seconds === 'number' && shot.seconds > 0 && shot.seconds <= MOST_SECONDS;
    const shown = stretchOf(shot?.from);
    if (shot?.shot !== 'take' || !shown || !isLine(shot.to, lines.length) || (shot.from as number) > shot.to || !lasts) { leftOut.push({ shot: place, what: 'take' }); continue; }
    let voice: Voice | undefined;
    const asked = shot.voice as Record<string, unknown> | undefined;
    if (asked && typeof asked === 'object') {
      const line = isLine(asked.step, lines.length) ? spoken(lines[asked.step], looks) : null, part = typeof asked.part === 'string' ? plain(asked.part).slice(0, MOST_IN_FILM.part) : '';
      if (line?.text.trim() && (!part || plain(line.text).includes(part))) voice = { step: asked.step as number, ...part && { part } };
      else leftOut.push({ shot: place, what: 'quote', wanted: asked });
    }
    const written = (Array.isArray(shot.words) ? shot.words : []).map(onScreen), told = written.flatMap(one => one.shown ?? []).slice(0, MOST_WORDS);
    if (shot.words !== undefined && (!Array.isArray(shot.words) || written.some(one => !one.whole) || written.length > MOST_WORDS)) leftOut.push({ shot: place, what: 'words', wanted: shot.words });
    const parts = Array.isArray(shot.split) ? shot.split.slice(0, MOST_SPLIT).flatMap(part => {
      const asked = (part && typeof part === 'object' ? part : {}) as Record<string, unknown>, framing = framingOf(asked, jacklings);
      return FRAMING.every(key => asked[key] === undefined || asked[key] === false || framing[key] !== undefined) ? [framing] : [];
    }) : [];
    const split = parts.length >= 2 ? parts : undefined, own = split ? {} : framingOf(shot, jacklings);
    const take: Take = {
      shot: 'take', from: shot.from as number, to: Math.min(shot.to, shown.to - 1), seconds: shot.seconds as number, ...own, ...split && { split },
      ...!split && shot.whip === true && shots.at(-1)?.shot === 'take' && { whip: true as const },
      ...voice && { voice }, ...told.length && { words: told }, ...!split && shot.cover === true && { cover: true as const }, ...!split && shot.intro === true && own.on !== undefined && { intro: true as const } };
    shots.push(take);
    const lost = Object.fromEntries(CAMERA.filter(key => shot[key] !== undefined && shot[key] !== false && (key === 'split' ? !split || split.length < (shot.split as unknown[]).length : take[key] === undefined)).map(key => [key, shot[key]]));
    if (Object.keys(lost).length) leftOut.push({ shot: place, what: 'camera', wanted: lost });
  }
  const title = words(given?.title, MOST_IN_FILM.title), whole = typeof given?.story === 'string' ? given.story.trim() : '';
  const story = whole.length > MOST_IN_FILM.story ? whole.slice(0, MOST_IN_FILM.story).replace(/(?<=[.!?])[^.!?]*$/, '') : whole || undefined;
  const credits: Credit[] = [];
  for (const one of Array.isArray(given?.credits) ? given.credits as Record<string, unknown>[] : []) {
    const jackling = one?.jackling;
    if (!jacklings.has(jackling) || credits.some(noted => noted.jackling === jackling)) continue;
    const role = words(one.role, MOST_IN_FILM.role), group = words(one.group, MOST_IN_FILM.group);
    const moment = stretchOf(one.moment) ? one.moment as number : undefined;
    const did = [...new Set((Array.isArray(one.did) ? one.did : []).map(what => words(what, MOST_IN_FILM.did)).filter(Boolean))].slice(0, MOST_CREDITED.did) as string[];
    credits.push({ jackling: jackling as number, ...role && { role }, ...group && { group }, ...moment !== undefined && { moment }, ...did.length && { did } });
  }
  const crew = (Array.isArray(given?.crew) ? given.crew as Record<string, unknown>[] : []).flatMap(one => {
    const what = words(one?.what, MOST_IN_FILM.crew), who = words(one?.who, MOST_IN_FILM.crew);
    return what && who ? [{ what, who }] : [];
  }).slice(0, MOST_CREDITED.crew);
  return { film: { ...title && { title }, ...story && { story }, shots: shots.some(shot => shot.shot === 'take') ? shots : [], ...credits.length && { credits }, ...crew.length && { crew } },
           dropped: leftOut.filter(left => left.what !== 'camera').length, leftOut };
}

/** The take a film's poster is taken from: the first marked as cover, else the first. */
export const posterTake = (shots: readonly Shot[]): Take | undefined =>
  shots.find((shot): shot is Take => shot.shot === 'take' && !!shot.cover) ?? shots.find((shot): shot is Take => shot.shot === 'take');

/** By shot, the jackling it introduces: the first take marked so for it, else the first that is on it. */
export function introductions(shots: readonly Shot[]): Map<number, number> {
  const found = new Map<number, number>();
  for (const marked of [true, false]) {
    for (const [i, shot] of shots.entries()) {
      if (shot.shot === 'take' && shot.on !== undefined && !found.has(shot.on) && (!marked || shot.intro)) found.set(shot.on, i);
    }
  }
  return new Map([...found].map(([jackling, shot]) => [shot, jackling]));
}

/** The film's chapter cards, in order: its own parts, not the scene's chapters. */
export const filmChapters = (film: Pick<Film, 'shots'> | null | undefined): { title: string; tells?: string }[] =>
  (film?.shots ?? []).flatMap(shot => (shot.shot === 'card' && shot.chapter ? [{ title: shot.text, ...shot.sub && { tells: shot.sub } }] : []));

/** `start` to `end`: seconds of the film. `first` to `last`: seconds of the scene; a card waits at `first`. */
export type Timed = Shot & { start: number; end: number; first: number; last: number };

const cardStays = (shot: Card) => Math.min(8, Math.max(2.5, 1.2 + (count(shot.text) + count(shot.sub)) / READS));

export function reel(film: Pick<Film, 'shots'> | null | undefined, lines: readonly Line[]): { shots: Timed[]; length: number } {
  const shots: Timed[] = [], at = (line: number) => lines[line]?.t ?? 0;
  let start = 0;
  for (const shot of film?.shots ?? []) {
    const lasts = shot.shot === 'card' ? cardStays(shot) : shot.seconds;
    shots.push(shot.shot === 'card' ? { ...shot, start, end: start + lasts, first: 0, last: 0 } : { ...shot, start, end: start + lasts, first: at(shot.from), last: at(shot.to) });
    start += lasts;
  }
  // A card shows over the picture of the take after it (or before it, at the end).
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i]!;
    if (shot.shot !== 'card') continue;
    const next = shots[i + 1], before = shots.slice(0, i).findLast(one => one.shot === 'take');
    shot.first = shot.last = next ? next.first : before?.last ?? 0;
  }
  return { shots, length: start };
}
