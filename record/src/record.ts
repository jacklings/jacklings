// The record: what happened on a stage, one line per thing that happened, in the order of time.
// A jackling is a chat: it is told, and it thinks, writes or acts. Things enter, change and exit. Viewers are shown effects.

export type Id = number | string;
export type Position = [x: number, y: number, z: number];

/** A block in the grid has no id: it is the block at its position. Out of the grid it has one, as every other thing. */
export const BLOCK = 'block';

/** Which thing. What it is is the stage's own word; a jackling is { what: 'jackling', id: its number }. */
export type Ref = { what: string; id: Id; at?: undefined } | { what: typeof BLOCK; at: Position; id?: undefined };

export const STAGE = { what: 'stage', id: 'stage' } as const satisfies Ref;

/** The verb a jackling answers what it is asked with: readers find answers by it. */
export const ANSWER = 'answer';

/** The state of anything in the record: a block, a jackling, a timer, a ballot, the stage itself. Besides its structure (`at`, `turn`, `tilt`, `heldBy`), all it has are facts. */
export interface ThingState {
  what: string;
  id?: Id;
  kind?: string;
  at?: Position;
  /** Degrees around the vertical. */
  turn?: number;
  /** Degrees leaning, in the direction it faces. */
  tilt?: number;
  heldBy?: Id;
  [fact: string]: unknown;
}

interface Happened {
  /** Seconds since the scene began. */
  t: number;
  /** The line that caused it, by its place in the record. */
  of?: number;
  /** Kept from viewers until a phase that reveals begins. */
  secret?: true;
}

interface OfAMind extends Happened { who: number }

/** A message reached a mind. The text is what it read, word for word; why it got it is the line it is of. */
/** `refused`: the answer to an act that did nothing. */
export interface Told extends OfAMind { type: 'told'; text: string; refused?: true }

export interface Think extends OfAMind { type: 'think'; text: string }

/** A message to us, not to anyone on the stage. */
export interface Write extends OfAMind { type: 'write'; text: string }

/** One tool call, written when it begins. Its answer is a Told of it. */
export interface Act extends OfAMind { type: 'act'; tool: string; args: Record<string, unknown> }

/** A thing comes onto the stage, whole. */
export interface Enter extends Happened { type: 'enter'; thing: ThingState }

/** Only what differs. Null: it has that no more. A block leaving the grid gets its `id` here, with `at: null`. */
export type Now = { [Property in Exclude<keyof ThingState, 'what'>]?: ThingState[Property] | null };

/** One thing is different. */
export interface Change extends Happened {
  type: 'change';
  thing: Ref;
  now: Now;
  /** Seconds it takes to become so. */
  over?: number;
  /** The way it takes, when the way matters. */
  path?: Position[];
}

/** A thing is on the stage no more. */
export interface Exit extends Happened { type: 'exit'; thing: Ref }

/** Nothing is different: viewers are shown something. What it looks like is in the stage's looks, under its name. */
export interface Effect extends Happened {
  type: 'effect';
  what: string;
  thing?: Ref;
  at?: Position;
  /** Seconds it lasts. */
  over?: number;
  text?: string;
}

/** A stretch of a scene, named by its kind, which no other phase of the scene has. `title`: as it is shown, else its kind is. `most`: the seconds it lasts at most;
 *  without, until it ends itself or the scene's time is up, which no phase outlasts.
 *  `reveals`: from its beginning on, viewers see all secrets. `countdown`: viewers are shown the time left; what its jacklings are told of it, the stage's rules say.
 *  `phases`: its own line, which only the stage's rules begin; while one of them goes on, it waits. */
export interface Phase { kind: string; title?: string; most?: number; reveals?: true; countdown?: true; phases?: Phase[] }
const PHASE_KEYS = Object.keys({ kind: true, title: true, most: true, reveals: true, countdown: true, phases: true } satisfies Record<keyof Phase, true>) as (keyof Phase)[];
/** A phase as the start line lists it: of what else it is, nothing. */
export const markOf = (phase: Phase): Phase => Object.fromEntries(PHASE_KEYS.filter(key => phase[key] !== undefined)
  .map(key => [key, key === 'phases' ? phase.phases!.map(markOf) : phase[key]])) as unknown as Phase;

/** A phase, as each who reads phases has its own, with its line. */
interface Lined<P> { kind: string; phases?: readonly P[] }

/** Every phase of a line, with those of its phases, in order. */
export const allPhases = <P extends Lined<P>>(phases: readonly P[]): P[] => phases.flatMap(phase => [phase, ...allPhases(phase.phases ?? [])]);

/** Where the phase of this kind is: the line it is in, and `of`, the phase whose line that is; of the outermost, none. */
export function phasePlace<P extends Lined<P>>(line: readonly P[], kind: string, of?: P): { phase: P; line: readonly P[]; of?: P } | undefined {
  for (const phase of line) {
    if (phase.kind === kind) return { phase, line, ...of && { of } };
    const found = phase.phases && phasePlace(phase.phases, kind, phase);
    if (found) return found;
  }
  return undefined;
}

/** Of a block: its kind, angles and facts. */
export type Palette = [kind: string, turn: number, tilt: number, facts?: Record<string, unknown>];

/** The blocks of a 16×16×16 cube of the grid, from the block at 16 × `at`. `blocks` are runs, `[count, entry, count, entry, …]`, x fastest, then y, then z;
 *  entry 0 is empty, entry n is `palette[n - 1]`. */
export interface Section { at: Position; palette: Palette[]; blocks: number[] }

/** How early the AI sums up the conversation to save tokens: 'low' late, 'high' early; 'none' leaves it to the AI. */
export const SAVINGS = ['none', 'low', 'medium', 'high'] as const;
export type Saving = typeof SAVINGS[number];
export const USUAL_SAVING: Saving = 'medium';
export const isSaving = (level: unknown): level is Saving => (SAVINGS as readonly unknown[]).includes(level);

/** Who plays a part, as the person gave it: `count` jacklings, each of this role, with the model its mind runs on (like claude/opus), and this prompt.
 *  `names`: of the first of them, in order, the names they have; the stage names the others. */
export interface Actor { role: string; model: string; prompt: string; count: number; names?: string[] }

/** The first line: the stage, how it was set up, and every thing that is there before anything happens. */
export interface Start {
  type: 'start';
  t: 0;
  stage: string;
  /** All of the stage's settings: those given, the others as usual. */
  settings: Record<string, unknown>;
  /** As given: the jacklings are made of them, `count` of each actor, in order. */
  cast: Actor[];
  /** How early its minds sum up their conversations. */
  saving: Saving;
  /** The most the whole scene runs: when they are up, it ends, whatever phase goes on. */
  minutes: number;
  /** The scene's line, one after another, each with its own; a stage thing's `phase` is the kind of the one that goes on. */
  phases: Phase[];
  seed: number;
  /** Unix milliseconds. */
  began: number;
  /** The blocks in the grid; sections with none are left out. */
  blocks: Section[];
  /** Every other thing. */
  things: ThingState[];
}

export type Line = Start | Told | Think | Write | Act | Enter | Change | Exit | Effect;
