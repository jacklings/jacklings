// What a scene is started with, read from what is given: by `POST /api/scenes`, and in a setup file of `jacklings record`.
// Each key is read here once; a key that is none of them is refused.

import type { Actor, Params } from '@jacklings/host';
import { isSaving, SAVINGS } from '@jacklings/record';
import { ID, lensRunOf, REVIEW, type LensRun } from '@jacklings/scene';

/** A scene's params, how it is recorded, and the lenses that run after it. What is not given is as usual (`usualParams`);
 *  an actor without a model is on the usual one. */
export interface StartWish extends Partial<Params> {
  /** The stage's id. */
  stage: string;
  /** The runs that follow the scene, each of a lens here that builds or of the review (`review`), each once. Not given:
   *  those of `after`. */
  lenses?: LensRun[];
  /** Where `lenses` is not given, the makers that follow the scene, each on the usual AI; not given either: the
   *  recorder's own `after`, which is none unless it was started with some. */
  after?: string[];
}

export const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** A scene's actors as given: each its role, model (none: the usual), prompt (none: empty) and count, which is 1 unless given. Whether they fit the stage, `problems` says. */
function actors(given: unknown): Actor[] {
  if (!Array.isArray(given)) throw new Error('The cast is a list.');
  return given.map((one: unknown, at) => {
    const actor = isObject(one) ? one : {}, optional = (value: unknown) => (value === undefined ? '' : text(value));
    const [role, model, prompt, count] = [text(actor.role), optional(actor.model), optional(actor.prompt), actor.count === undefined ? 1 : actor.count];
    const names = actor.names === undefined ? [] : Array.isArray(actor.names) && actor.names.every(name => typeof name === 'string') ? actor.names as string[] : undefined;
    if (role === undefined || model === undefined || prompt === undefined || typeof count !== 'number' || names === undefined) throw new Error(`Actor ${at + 1} needs a role, as a text; a model and a prompt, if any, as texts; a count, if any, as a number; and names, if any, as a list of texts.`);
    return { role, model, prompt, count, ...names.length && { names } };
  });
}

/** What runs after a scene, as `after` and `--after` name it: makers, the review (`review`) or a lens by its id. */
export function makersOf(value: unknown): string[] {
  const makers = typeof value === 'string' ? value.split(',').map(one => one.trim()).filter(Boolean) : value;
  return Array.isArray(makers) && makers.every(one => typeof one === 'string' && (one === REVIEW || ID.test(one))) ? makers as string[]
    : fault('What runs after a scene is a list of makers: review, or a lens by its id (author/name).');
}

/** How each key of a start is read: what it is, else why not, thrown. */
const READ: { [Key in keyof StartWish]-?: (value: unknown) => NonNullable<StartWish[Key]> } = {
  stage: value => text(value) ?? fault('The stage is named by a text.'),
  settings: value => (isObject(value) ? value : fault('The settings are an object.')),
  cast: actors,
  saving: value => (isSaving(value) ? value : fault(`The saving is one of ${SAVINGS.join(', ')}.`)),
  minutes: value => (typeof value === 'number' ? value : fault('The minutes are a number.')),
  lenses: value => {
    const runs = (Array.isArray(value) ? value : fault('The lenses are a list of lens runs.')).map(one => lensRunOf(one)).map(run => (typeof run === 'string' ? fault(run) : run));
    return new Set(runs.map(run => run.lens)).size === runs.length ? runs : fault('Each lens runs once after a scene.');
  },
  after: makersOf,
};

const KEYS = Object.keys(READ);

function fault(why: string): never {
  throw new Error(why);
}

/** A start as given: what is not given is not there; the stage must be. */
export function startWishOf(given: unknown): StartWish {
  const wish = isObject(given) ? given : fault(`A start is an object: { ${KEYS.map(key => `"${key}"`).join(', ')} }.`);
  const other = Object.keys(wish).find(key => !KEYS.includes(key));
  if (other) fault(`A start is { ${KEYS.map(key => `"${key}"`).join(', ')} }: there is no "${other}".`);
  if (wish.stage === undefined) fault('Which stage? A start names it: "stage".');
  return Object.fromEntries(Object.entries(wish).filter(([, value]) => value !== undefined)
    .map(([key, value]) => [key, READ[key as keyof StartWish](value)])) as unknown as StartWish;
}
