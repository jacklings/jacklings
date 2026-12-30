// Whether what was read from a file is a shape, and are a stage's looks: a scene may be hand-made,
// and a player draws what it is given. What is not right is left out and named; nothing is mended.

import { CLOCK_FORMATS, LOUDNESSES, MOVES, NO_LOOKS, type Highlights, type Icon, type Looks, type Show } from './looks.ts';
import { SIDES } from '@jacklings/record';
import { AXES, GIVEN, MOTIONS, type Joint, type Shape } from './shape.ts';

export const MOST_PARTS = 600, MOST_JOINTS = 40, MOST_MOTIONS = 20, MOST_GIVEN = 12;
export const MOST_STATES = 12, MOST_BARS = 6, MOST_SHOWS = 8, MOST_PINNED = 3, MOST_LABEL = 24, MOST_FALLING = 2000, MOST_HIGHLIGHTS = 100;
const FAR = 1000;

type Read = Record<string, unknown>;
type Is = (value: unknown) => boolean;

const read = (value: unknown): Read | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Read : null);
const number = (value: unknown, least = -FAR, most = FAR): value is number => typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most;
const or = (is: Is): Is => value => value === undefined || is(value);
const triple: Is = value => Array.isArray(value) && value.length === 3 && value.every(one => number(one));
const sized: Is = value => triple(value) && (value as number[]).every(side => side > 0);
const among = (words: readonly string[]): Is => value => words.includes(value as string);
const named: Is = value => typeof value === 'string' && value.length > 0 && value.length <= 60;
const label: Is = value => typeof value === 'string' && value.trim().length > 0 && value.length <= MOST_LABEL;
const yes: Is = value => value === true;
const either: Is = value => typeof value === 'boolean';
const share: Is = value => number(value, 0, 1);
const whole = (least: number, most: number): Is => value => Number.isInteger(value) && number(value, least, most);
const list = (most: number, is: Is): Is => value => Array.isArray(value) && value.length <= most && value.every(is);
export const isColour = (value: unknown): value is string => typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
export const isIcon = (value: unknown): value is Icon =>
  (typeof value === 'string' ? /^[a-z0-9-]{1,60}$/.test(value) : typeof read(value)?.path === 'string' && /^[MmLlHhVvCcSsQqTtAaZzEe0-9\s,.+-]{1,4000}$/.test(read(value)!.path as string));

/** The first field that is not right, or one it has not. */
const wrongField = (value: unknown, fields: Record<string, Is>): string | undefined => {
  const given = read(value);
  if (!given) return '';
  return Object.keys(given).find(field => !Object.hasOwn(fields, field)) ?? Object.keys(fields).find(field => !fields[field]!(given[field]));
};
const fits = (fields: Record<string, Is>): Is => value => wrongField(value, fields) === undefined;

const whenOf = (joints: Read): Is => value => {
  const when = read(value);
  if (!when) return false;
  if ('is' in when) return !wrongField(when, { is: named, least: or(number) });
  if ('away' in when) return Object.keys(when).length === 1 && Object.hasOwn(joints, when.away as string);
  return Object.keys(when).length === 1 && Object.hasOwn(SIDES, when.beside as string);
};

function noneHangsOnItself(joints: Record<string, Joint>): boolean {
  return Object.keys(joints).every(name => {
    const seen = new Set<string>();
    for (let at: string | undefined = name; at !== undefined; at = joints[at]?.on) {
      if (seen.has(at)) return false;
      seen.add(at);
    }
    return true;
  });
}

export function isShape(value: unknown): value is Shape {
  const shape = read(value), joints = read(shape?.joints ?? {});
  if (!shape || !joints || Object.keys(joints).length > MOST_JOINTS) return false;
  const joint: Is = name => Object.hasOwn(joints, name as string), when = whenOf(joints);
  const motion: Is = value => {
    const { as, ...rest } = read(value) ?? {}, timed = { every: (one: unknown) => number(one, 0.01) }, base = { joint, does: among(MOTIONS), axis: among(AXES), by: number };
    return as === 'wave' ? fits({ ...base, ...timed, when: or(when) })(rest)
      : as === 'leap' || as === 'sweep' ? fits({ ...base, ...timed, lasts: one => number(one, 0.01), when: or(when) })(rest)
      : as === 'held' && fits({ ...base, when })(rest);
  };
  return Object.values(joints).every(fits({ at: triple, on: or(joint) })) && noneHangsOnItself(joints as Record<string, Joint>) && !wrongField(shape, {
    parts: list(MOST_PARTS, fits({ size: sized, at: triple, colour: or(isColour), light: or(one => number(one, -1, 1)), glows: or(yes), round: or(one => number(one, 0)),
                                    joint: or(joint), shows: or(among(['clock'])), when: or(when) })),
    joints: or(value => !!read(value)), motions: or(list(MOST_MOTIONS, motion)),
    gives: or(list(MOST_GIVEN, fits({ gives: among(GIVEN), from: triple, many: whole(1, MOST_GIVEN), colour: or(isColour), when: or(when) }))),
    walks: or(fits({ hops: one => number(one, 0) })), colour: or(isColour),
  });
}

const SHOWS: Record<Show['shows'], Record<string, Is>> = {
  bursts: { size: or(value => number(value, 0.1, 20)), colour: or(isColour) },
  links: { colour: or(isColour) },
  rises: {},
  announces: {},
  shakes: { by: value => number(value, 0, 2) },
  falls: { colour: isColour, many: whole(1, MOST_FALLING), speed: value => number(value, 0.1, 100) },
};

const isShow: Is = value => {
  const { shows, ...more } = read(value) ?? {};
  return Object.hasOwn(SHOWS, shows as string) && !wrongField(more, SHOWS[shows as Show['shows']]);
};

/** The looks that are sound, and in `wrong` a sentence for each that was left out. */
export function checkedLooks(raw: unknown): { looks: Looks; wrong: string[] } {
  const given = read(raw) ?? {}, wrong: string[] = [];
  const table = <Value>(name: string, called: string, why: (value: unknown) => string | undefined): Record<string, Value> => {
    if (given[name] !== undefined && !read(given[name])) wrong.push(`Its ${name} are no table.`);
    return Object.fromEntries(Object.entries(read(given[name]) ?? {}).filter(([key, value]) => {
      const found = key ? why(value) : 'it has no name.';
      if (found !== undefined) wrong.push(`${called} "${key}": ${found || 'it says nothing.'}`);
      return found === undefined;
    })) as Record<string, Value>;
  };
  const shapes = table<Shape>('shapes', 'The shape', value => (isShape(value) ? undefined : 'it is no shape.'));
  const shape: Is = name => typeof name === 'string' && Object.hasOwn(shapes, name);
  const look = {
    colour: or(isColour), shape: or(shape), figure: or(named), opacity: or(share), lying: or(either),
    states: or(list(MOST_STATES, fits({ when: whenOf({}), colour: or(isColour), shape: or(shape), opacity: or(share), lying: or(either) }))),
    bars: or(list(MOST_BARS, fits({ fact: named, most: value => number(value, 0.001), icon: isIcon }))),
    writing: or(named), ring: or(named), sits: or(named), clock: or(fits({ phase: named, format: among(CLOCK_FORMATS) })),
  };
  const blockLook = { ...look, surface: or(among(['water'])) };
  const said = (fields: Record<string, Is>) => (value: unknown) => {
    const field = wrongField(value, fields);
    return field === undefined ? undefined : field && `its "${field}" is not right.`;
  };
  const single = <Value>(name: string, fields: Record<string, Is>): Value => {
    if (given[name] === undefined) return {} as Value;
    const why = said(fields)(given[name]);
    if (why !== undefined) wrong.push(`The look of the ${name}: ${why || 'it is no look.'}`);
    return (why === undefined ? given[name] : {}) as Value;
  };
  const names = list(MOST_HIGHLIGHTS, named), highlighted = said({ acts: names, effects: names })(given.highlights);
  if (highlighted !== undefined) wrong.push(`The highlights: ${highlighted || 'they are no lists.'}`);
  return {
    looks: {
      ...NO_LOOKS, shapes,
      stage: single('stage', { light: or(named), sea: or(named), sky: or(named), weather: or(named), pinned: or(list(MOST_PINNED, fits({ fact: named, label }))) }),
      blocks: table('blocks', 'The look of block', said(blockLook)),
      items: table('items', 'The look of item', said(look)),
      growths: table('growths', 'The look of growth', said(look)),
      creatures: table('creatures', 'The look of creature', said(look)),
      jackling: single('jackling', look),
      mark: single('mark', look),
      acts: table('acts', 'How to show the act', said({ icon: or(isIcon), moves: or(among(MOVES)), holds: or(shape), words: or(named), loudness: or(among(LOUDNESSES)) })),
      effects: table('effects', 'How to show the effect', said({ shows: list(MOST_SHOWS, isShow) })),
      highlights: highlighted === undefined ? given.highlights as Highlights : { acts: [], effects: [] },
    },
    wrong,
  };
}
