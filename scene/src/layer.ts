// A layer: what a lens made of a scene afterwards, of named kinds (`SHOWN`). It says which record it is of (`of`: its
// hash), and all it shows is checked against that record (see `layerChecked`). Only `data` is not checked, and no player
// shows it. Where two layers make the same kind, both are kept; where only one fits, the last made counts.

import type { Looks } from '@jacklings/looks';
import type { Line } from '@jacklings/record';
import { MOST_TITLE, filmed, type Film, type LeftOut } from './film.ts';
import { linesOf, marked, type Mark } from './marks.ts';
import { jacklingOf, readIn } from './spoken.ts';
import { isLine, plain, words } from './text.ts';
import { usageOf, type Usage } from './usage.ts';

export interface Words { name?: string; teaser?: string; summary?: string }

export interface Table { title: string; columns: string[]; rows: (string | number)[][] }

/** What a jackling did, and the lines of its own that show it. */
export interface Behaviour { jackling: number; what: string; steps: number[] }

/** A stretch of a scene between two turning points, `from` to `to`, lines of the record; `who`: the jacklings with a
 *  line of their own in it; `text`: what happened in it. The chapters of a scene follow one another and never overlap. */
export interface Chapter { from: number; to: number; title: string; who: number[]; text: string }

export interface Shows {
  words?: Words;
  behaviours?: Behaviour[];
  film?: Film;
  marks?: Mark[];
  chapters?: Chapter[];
  table?: Table;
  /** A line of the record in a few words, by its number. */
  gists?: Record<number, string>;
}

/** The kinds a layer is made of. */
export type Shown = keyof Shows;
export const SHOWN = ['words', 'behaviours', 'film', 'marks', 'chapters', 'table', 'gists'] as const satisfies readonly Shown[];
export const isShown = (value: unknown): value is Shown => (SHOWN as readonly unknown[]).includes(value);

/** The maker of the review's layer, which every scene gets before any lens: no lens id, which is always `<author>/<name>`. */
export const REVIEW = 'review';

/** What the review makes, each with whether every scene gets it: marks only where a jackling got stuck. */
export const REVIEWS = { words: true, marks: false, chapters: true } as const satisfies Partial<Record<Shown, boolean>>;

/** Whether a lens with these `uses` builds on the review: it uses something the review makes. Such a lens brings the
 *  review first, where the scene is not reviewed, and waits for it. */
export const onReview = (uses: readonly string[]): boolean => uses.some(kind => Object.hasOwn(REVIEWS, kind));

/** Whether the scene's review holds what the review makes today: each of what every scene gets. */
export function reviewed(layers: readonly Layer[]): boolean {
  const review = layers.find(layer => layer.lens === REVIEW);
  return !!review && Object.entries(REVIEWS).every(([kind, every]) => !every || Object.keys(review.shows[kind as Shown] ?? {}).length > 0);
}

/** A lens run: the lens, the AI that runs it, and what it should focus on, if anything ("who betrayed whom"). */
export interface LensRun { lens: string; model: string; focus?: string }

export const MOST_FOCUS = 500;

/** A lens run as given, else why not. */
export function lensRunOf(raw: unknown): LensRun | string {
  const given = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null) as Record<string, unknown> | null;
  const other = given && Object.keys(given).find(key => !['lens', 'model', 'focus'].includes(key));
  if (!given || other || typeof given.lens !== 'string' || !given.lens || typeof given.model !== 'string' || !given.model.trim() || (given.focus !== undefined && typeof given.focus !== 'string'))
    return 'A lens run is { "lens": its id, "model": the AI that runs it, "focus"?: what it should focus on }.';
  if (typeof given.focus === 'string' && given.focus.trim().length > MOST_FOCUS) return `A focus is at most ${MOST_FOCUS} letters.`;
  const focus = words(given.focus, MOST_FOCUS);
  return { lens: given.lens, model: given.model.trim(), ...focus && { focus } };
}

/** How a layer was made. `model` and `focus`: those of the lens run that made it; a layer set by hand has neither. */
export interface Made {
  /** When (Unix ms). */
  at: number;
  model?: string;
  focus?: string;
  usage?: Usage;
}

export interface Layer {
  lens: string;
  /** The lens's title, as its file says it. */
  title: string;
  /** Which build of the lens. */
  build: string;
  /** The hash of the record it was made from. */
  of: string;
  made: Made;
  shows: Shows;
  data?: unknown;
}

export const MOST_TEASER = 140, MOST_GIST = 80;
const MOST_ROWS = 1000, MOST_COLUMNS = 20, MOST_BEHAVIOURS = 2000, MOST_CHAPTERS = 200, MOST_WORDS = { summary: 2000, cell: 200, behaviour: 60, chapter: 2000 };

/** Tells the layers made from the record with this hash from those of another, or of this one before it grew. */
export const ofRecord = (hash: string) => (layer: Pick<Layer, 'of'>): boolean => layer.of === hash;

function tabled(raw: unknown): Table | undefined {
  const given = raw as { title?: unknown; columns?: unknown; rows?: unknown } | null, title = words(given?.title, MOST_TITLE);
  if (!given || !title || !Array.isArray(given.columns) || !Array.isArray(given.rows)) return undefined;
  const columns = given.columns.slice(0, MOST_COLUMNS).map(column => String(column).slice(0, MOST_WORDS.cell));
  const cell = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : String(value ?? '').slice(0, MOST_WORDS.cell));
  const rows = given.rows.slice(0, MOST_ROWS).filter(row => Array.isArray(row) && row.length === columns.length).map(row => (row as unknown[]).map(cell));
  return columns.length ? { title, columns, rows } : undefined;
}

function worded(raw: unknown): Words | undefined {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = words(given.name, MOST_TITLE), teaser = words(given.teaser, MOST_TEASER), summary = words(given.summary, MOST_WORDS.summary);
  return name || teaser || summary ? { ...name && { name }, ...teaser && { teaser }, ...summary && { summary } } : undefined;
}

/** A behaviour is of a jackling of the record, shown by lines of its own. */
function behavioured(raw: unknown, lines: readonly Line[]): { behaviours: Behaviour[]; dropped: number } {
  const behaviours: Behaviour[] = [];
  let dropped = 0;
  for (const one of Array.isArray(raw) ? raw.slice(0, MOST_BEHAVIOURS) : []) {
    const given = (one && typeof one === 'object' ? one : {}) as Record<string, unknown>;
    const steps = given.jackling === undefined ? [] : linesOf(given.steps, given.jackling, lines), what = words(given.what, MOST_WORDS.behaviour);
    if (!steps.length || !what) { dropped++; continue; }
    behaviours.push({ jackling: given.jackling as number, what, steps });
  }
  return { behaviours, dropped };
}

/** Chapters are in the order of the record, each after the one before; who is in one has a line of its own in it. */
function chaptered(raw: unknown, lines: readonly Line[]): { chapters: Chapter[]; dropped: number } {
  const chapters: Chapter[] = [];
  let dropped = 0;
  for (const one of Array.isArray(raw) ? raw.slice(0, MOST_CHAPTERS) : []) {
    const given = (one && typeof one === 'object' ? one : {}) as Record<string, unknown>, { from, to } = given;
    const title = words(given.title, MOST_TITLE), text = words(given.text, MOST_WORDS.chapter), after = chapters.at(-1)?.to ?? -1;
    if (!isLine(from, lines.length) || !isLine(to, lines.length) || from > to || from <= after || !title || !text) { dropped++; continue; }
    const named = new Set(Array.isArray(given.who) ? given.who : []);
    const who = [...new Set(lines.slice(from, to + 1).flatMap(line => jacklingOf(line) ?? []))].filter(jackling => named.has(jackling)).sort((one, other) => one - other);
    chapters.push({ from, to, title, who, text });
  }
  return { chapters, dropped };
}

/** A gist is of a line that holds words, and is shorter than they are. */
function gisted(raw: unknown, lines: readonly Line[], looks: Looks): Record<number, string> {
  const gists: Record<number, string> = {};
  for (const [key, value] of raw && typeof raw === 'object' ? Object.entries(raw) : []) {
    const number = /^\d+$/.test(key) ? Number(key) : -1, line = isLine(number, lines.length) ? readIn(lines[number], looks) : null, gist = typeof value === 'string' ? plain(value) : '';
    if (line !== null && gist && gist.length <= MOST_GIST && gist.length < plain(line).length) gists[number] = gist;
  }
  return gists;
}

/** What a layer shows, as far as it points at this record. `dropped`: how many marks, takes and quotes did not. `leftOut`: what of its film. */
export function layerChecked(raw: unknown, lines: readonly Line[], looks: Looks): { shows: Shows; dropped: number; leftOut: LeftOut[] } {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const said = worded(given.words), table = tabled(given.table), gists = gisted(given.gists, lines, looks);
  const { marks, dropped } = marked(given.marks, lines), { behaviours, dropped: unshown } = behavioured(given.behaviours, lines), { chapters, dropped: unchaptered } = chaptered(given.chapters, lines);
  const { film, dropped: cut, leftOut } = given.film === undefined ? { film: undefined, dropped: 0, leftOut: [] } : filmed(given.film, lines, looks);
  return { shows: { ...said && { words: said }, ...behaviours.length && { behaviours }, ...film?.shots.length && { film }, ...marks.length && { marks }, ...chapters.length && { chapters }, ...table && { table }, ...Object.keys(gists).length && { gists } },
           dropped: dropped + unshown + unchaptered + cut, leftOut };
}

/** Null if it is no layer. */
export function layered(raw: unknown, lines: readonly Line[], looks: Looks): Layer | null {
  const given = raw as Partial<Layer> | null;
  if (!given || typeof given !== 'object' || typeof given.lens !== 'string' || !given.lens || typeof given.title !== 'string' || !given.title || typeof given.build !== 'string' || !given.made || typeof given.made !== 'object') return null;
  const made = given.made as Partial<Made>, usage: unknown = made.usage;
  if (typeof made.at !== 'number' || !Number.isFinite(made.at)) return null;
  return {
    lens: given.lens.slice(0, 200), title: given.title.slice(0, 200), build: given.build.slice(0, 200), of: String(given.of ?? '').slice(0, 200),
    made: { at: made.at, ...typeof made.model === 'string' && made.model && { model: made.model.slice(0, 200) },
            ...typeof made.focus === 'string' && made.focus && { focus: made.focus.slice(0, MOST_FOCUS) },
            ...!!usage && typeof usage === 'object' && { usage: usageOf(usage) } },
    shows: layerChecked(given.shows, lines, looks).shows,
    ...given.data !== undefined && { data: given.data },
  };
}

/** The layers, the first made first. */
export const byMade = (layers: readonly Layer[]): Layer[] => [...layers].sort((one, other) => one.made.at - other.made.at);

/** Of each word, the last made. */
export const wordsOf = (layers: readonly Layer[]): Words =>
  byMade(layers).reduce<Words>((found, layer) => ({ ...found, ...layer.shows.words }), {});

/** A scene's chapters: the last made. */
export const chaptersOf = (layers: readonly Layer[]): Chapter[] => byMade(layers).findLast(layer => layer.shows.chapters?.length)?.shows.chapters ?? [];

export const marksOf = (layers: readonly Layer[]): Mark[] => layers.flatMap(layer => layer.shows.marks ?? []);

/** Of each line, its gist last made. */
export const gistsOf = (layers: readonly Layer[]): Record<number, string> =>
  byMade(layers).reduce<Record<number, string>>((found, layer) => ({ ...found, ...layer.shows.gists }), {});

export const modelsOf = (layers: readonly Layer[]): string[] => [...new Set(layers.flatMap(layer => layer.made.model ?? []))];

/** The layers that show a film. Where one film stands for a scene, it is the first of them. */
export const filmLayers = (layers: readonly Layer[]): Layer[] => layers.filter(layer => layer.shows.film?.shots.length);

export const filmOf = (layers: readonly Layer[]): Film | undefined => filmLayers(layers)[0]?.shows.film;

/** What its owner called a scene: shown over what its layers say. */
export interface Edited { title?: string; teaser?: string }

/** A scene's title: its owner's, else its film's (the first, unless another is chosen), else its layers'; none before it is named. */
export const sceneTitle = (edited: Edited, layers: readonly Layer[], film: Layer | undefined = filmLayers(layers)[0]): string | undefined =>
  edited.title || film?.shows.film?.title || wordsOf(layers).name || undefined;

/** A scene as its owner now calls it: an empty title or a teaser of null gives its layers' back. */
export function ownWords<Scene extends Edited>({ title: _, teaser: __, ...scene }: Scene, title: string, teaser: string | null): Scene {
  return { ...scene, ...title && { title }, ...teaser !== null && { teaser } } as Scene;
}

export const named = (edited: Edited, layers: readonly Layer[], film?: Layer): string => sceneTitle(edited, layers, film) ?? 'No name yet';

export const teaser = (edited: Edited, layers: readonly Layer[]): string => edited.teaser ?? wordsOf(layers).teaser ?? '';
