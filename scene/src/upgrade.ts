// Old scene files keep working: a scene of an older format is brought up to FORMAT one step at a
// time, before it is checked. Each bump of FORMAT adds its step at the end of STEPS.

import type { Line } from '@jacklings/record';
import { FORMAT, TEASER } from './bundle.ts';
import { recordHash } from './hash.ts';

type Raw = Record<string, unknown>;

const read = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Raw;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Its layers made of the record before, made of the record after. */
function rehashed(layers: unknown, before: unknown[], after: unknown[]): unknown[] {
  const was = recordHash(before as Line[]), is = recordHash(after as Line[]);
  return list(layers).map(layer => (read(layer).of === was ? { ...read(layer), of: is } : layer));
}

/** 19 to 20: the runtime is the scene's own, in its start line where a scene of 20 has it, no more a setting
 *  of its stage; a scene whose stage had no such setting ran as long as its phases last at most. The review
 *  is the recorder's own, no more a lens. */
function runtime(scene: Raw): Raw {
  const [first, ...rest] = list(scene.record), start = read(first);
  if (start.type !== 'start') return { ...scene, format: 20 };
  const { type, t, stage, settings: given, cast, saving, ...after } = start, { minutes, ...settings } = read(given);
  const lasting = list(start.phases).reduce<number>((sum, phase) => sum + (Number(read(phase).most) || 0), 0) / 60;
  const record = [{ type, t, stage, settings, cast, saving, minutes: typeof minutes === 'number' && minutes > 0 ? minutes : lasting, ...after }, ...rest];
  const { minutes: _, ...shown } = read(read(scene.stage).settings);
  return {
    ...scene, format: 20, stage: { ...read(scene.stage), settings: shown }, record,
    layers: rehashed(scene.layers, scene.record as unknown[], record).map(layer => (read(layer).lens === 'jacklings/review' ? { ...read(layer), lens: 'review' } : layer)),
  };
}

/** 20 to 21: a take's narration ("says") and headline are its words on screen, narration first. */
function onScreen(scene: Raw): Raw {
  const take = (shot: unknown): unknown => {
    const { says, headline, ...rest } = read(shot);
    const words = [typeof says === 'string' && { role: 'narration', text: says }, typeof headline === 'string' && { role: 'headline', text: headline }].filter(Boolean);
    return read(shot).shot === 'take' && words.length ? { ...rest, words } : shot;
  };
  const film = (layer: Raw): Raw => { const shows = read(layer.shows); return shows.film ? { ...layer, shows: { ...shows, film: { ...read(shows.film), shots: list(read(shows.film).shots).map(take) } } } : layer; };
  return { ...scene, format: 21, layers: list(scene.layers).map(layer => film(read(layer))) };
}

/** 21 to 22: a stage's card has its teaser, one short line; a scene of a stage before it says the first sentence of
 *  its about, cut short. */
function teaser(scene: Raw): Raw {
  const stage = read(scene.stage), card = read(stage.card), about = typeof card.about === 'string' ? card.about : '';
  const words = (about.trim().split(/(?<=[.!?…])\s+/)[0] ?? '').split(/\s+/).filter(Boolean);
  const line = words.length > TEASER.words ? `${words.slice(0, TEASER.words).join(' ').replace(/[,;:.!?…]+$/, '')}…` : words.join(' ');
  return { ...scene, format: 22, stage: { ...stage, card: { ...card, teaser: typeof card.teaser === 'string' ? card.teaser : line } } };
}

/** 22 to 23: a look may name the fact by which a jackling sits. No scene before it does. */
const sitting = (scene: Raw): Raw => ({ ...scene, format: 23 });

/** 23 to 24: a stage's look may pin facts over the scene. No scene before it does. */
const pinned = (scene: Raw): Raw => ({ ...scene, format: 24 });

/** 24 to 25: a host may have a place, where it is seen, and a film may be on it; a scene may have ended as an AI of it could not play. None before has either. */
const placedHost = (scene: Raw): Raw => ({ ...scene, format: 25 });

/** 25 to 26: a stage may have growth, which stands on a block and does not fill its cell. What grew before is a block of its own, and stays one. */
const growth = (scene: Raw): Raw => ({ ...scene, format: 26, looks: { ...read(scene.looks), growths: {} } });

/** The first format a step starts from, and each step from one format to the next. */
export const OLDEST = 19;
export const STEPS: ((scene: Raw) => Raw)[] = [runtime, onScreen, teaser, sitting, pinned, placedHost, growth];

/** The scene of the format it says, in FORMAT. Throws if its format is unknown here. */
export function upgraded(scene: Raw): Raw {
  const from = scene.format;
  if (!Number.isInteger(from) || (from as number) < OLDEST || (from as number) > FORMAT) throw new Error(`A scene in format ${String(from)}: this player knows formats ${OLDEST} to ${FORMAT}.`);
  return STEPS.slice((from as number) - OLDEST).reduce((step, up) => up(step), scene);
}
