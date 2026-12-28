// Whether what was read from a file is a sound record. One that is not is refused whole, with the
// line and what is wrong with it: a line's place is its number, so none can be left out.

import { BLOCK, STAGE, allPhases, isSaving, type Line, type Phase, type ThingState } from './record.ts';
import { blocksOf } from './sections.ts';
import { JACKLING, STATUSES, isMind, keyOf, take, thingOf, type JacklingState, type StageState, type Things } from './things.ts';


type Is = (value: unknown) => boolean;
type Read = Record<string, unknown>;

const read = (value: unknown): value is Read => !!value && typeof value === 'object' && !Array.isArray(value);
const text: Is = value => typeof value === 'string';
const number: Is = value => typeof value === 'number' && Number.isFinite(value);
const whole: Is = value => Number.isInteger(value) && (value as number) >= 0;
const seconds: Is = value => number(value) && (value as number) >= 0;
const id: Is = value => (text(value) && value !== '') || whole(value);
const position: Is = value => Array.isArray(value) && value.length === 3 && value.every(number);
const named: Is = value => text(value) && value !== '';
const word: Is = value => text(value) && /^\S+$/.test(value as string);
const ref: Is = value => read(value) && Object.keys(value).length === 2 && word(value.what) && (id(value.id) || (value.what === BLOCK && position(value.at)));
const maybe = (is: Is): Is => value => value === undefined || is(value);
const yes = maybe(value => value === true);
const PHASE_CHECKS: Record<keyof Phase, Is> = { kind: word, title: maybe(named), most: maybe(seconds), reveals: yes, countdown: yes, phases: maybe(value => Array.isArray(value) && value.length > 0 && value.every(phase)) };
const phase: Is = value => read(value) && Object.keys(value).every(key => Object.hasOwn(PHASE_CHECKS, key))
  && Object.entries(PHASE_CHECKS).every(([key, is]) => is(value[key]));
const section: Is = value => read(value) && position(value.at) && Array.isArray(value.palette) && Array.isArray(value.blocks)
  && value.palette.every(entry => Array.isArray(entry) && text(entry[0]) && number(entry[1]) && number(entry[2]) && maybe(read)(entry[3]))
  && value.blocks.every(whole) && value.blocks.filter((_, place) => place % 2 === 0).reduce((sum: number, count) => sum + (count as number), 0) === 4096
  && value.blocks.every((entry, place) => place % 2 === 0 || (entry as number) <= (value.palette as unknown[]).length);

const actor: Is = value => read(value) && text(value.role) && text(value.model) && text(value.prompt) && whole(value.count) && (value.count as number) >= 1
  && maybe(names => Array.isArray(names) && names.every(named))(value.names);

const happened = { t: seconds, of: maybe(whole), secret: yes };
const ofAMind = { ...happened, who: whole, text };

const LINE_CHECKS: { [Type in Line['type']]: Record<Exclude<keyof Extract<Line, { type: Type }>, 'type'>, Is> } = {
  start: { t: value => value === 0, stage: text, settings: read, cast: value => Array.isArray(value) && value.every(actor), saving: isSaving, minutes: value => number(value) && (value as number) > 0, phases: value => Array.isArray(value) && value.length > 0 && value.every(phase), seed: number, began: number, blocks: value => Array.isArray(value) && value.every(section), things: Array.isArray },
  told: { ...ofAMind, refused: yes },
  think: ofAMind,
  write: ofAMind,
  act: { ...happened, who: whole, tool: text, args: read },
  enter: { ...happened, thing: read },
  change: { ...happened, thing: ref, now: read, over: maybe(seconds), path: maybe(value => Array.isArray(value) && value.every(position)) },
  exit: { ...happened, thing: ref },
  effect: { ...happened, what: text, thing: maybe(ref), at: maybe(position), over: maybe(seconds), text: maybe(text) },
};

const THING_CHECKS: Record<'kind' | 'at' | 'turn' | 'tilt' | 'heldBy', Is> = { kind: text, at: position, turn: number, tilt: number, heldBy: id };
const STAGE_CHECKS: Record<keyof StageState, Is> = { phase: word, left: seconds, why: text, ended: named };
const JACKLING_CHECKS: Record<keyof JacklingState, Is> = {
  status: value => (STATUSES as readonly unknown[]).includes(value), why: text,
  name: text, names: value => read(value) && Object.values(value).every(text),
};

/** What the record itself reads of a thing: every other property is a fact of the stage. */
export type Structure = 'what' | 'id' | keyof typeof THING_CHECKS | keyof StageState | keyof JacklingState;
export const STRUCTURE = ['what', 'id', ...Object.keys(THING_CHECKS), ...Object.keys(STAGE_CHECKS), ...Object.keys(JACKLING_CHECKS)] as readonly Structure[];

/** What a jackling has from its first line on, and keeps. */
const JACKLING_KEPT: (keyof JacklingState)[] = ['status'];

/** `gone`: null is right, as in a change. */
function wrongProperty(what: unknown, properties: Read, gone: boolean): string | undefined {
  if (Object.hasOwn(properties, '__proto__')) return '__proto__';
  const known = { ...THING_CHECKS, ...what === STAGE.what && STAGE_CHECKS, ...what === JACKLING && JACKLING_CHECKS };
  const lost = (what === JACKLING ? JACKLING_KEPT : []).find(name => properties[name] === (gone ? null : undefined));
  return lost ?? Object.entries(known).find(([name, is]) => !(properties[name] === undefined || (gone && properties[name] === null) || is(properties[name])))?.[0];
}

function wrongThing(thing: unknown): string | undefined {
  if (!read(thing) || !word(thing.what)) return 'a thing says what it is, in one word.';
  if (thing.what === BLOCK ? !(id(thing.id) !== position(thing.at)) : !id(thing.id)) return thing.what === BLOCK ? 'a block in the grid has a position and no id, one out of it an id.' : 'a thing has an id.';
  if (thing.what === STAGE.what && thing.id !== STAGE.id) return 'there is one stage.';
  if (isMind(String(thing.what)) && !whole(thing.id)) return `the id of a ${String(thing.what)} is its number.`;
  const wrong = wrongProperty(thing.what, thing, false);
  return wrong && `the "${wrong}" of ${keyOf(thing as never)} is not right.`;
}

/** `entered`: ever, for a jackling is told and writes also after it left. */
interface Before { t: number; things: Things; entered: Set<unknown>; phases: Set<string> }

function wrongLine(raw: unknown, place: number, { t, things, entered, phases }: Before): string | undefined {
  if (!read(raw) || !Object.hasOwn(LINE_CHECKS, String(raw.type))) return 'a record has no such line.';
  const fields: Record<string, Is> = LINE_CHECKS[raw.type as Line['type']];
  const unknown = Object.keys(raw).find(field => field !== 'type' && !Object.hasOwn(fields, field));
  if (unknown !== undefined) return `such a line has no "${unknown}".`;
  const wrong = Object.entries(fields).find(([field, is]) => !is(raw[field]))?.[0];
  if (wrong !== undefined) return `its "${wrong}" is ${raw[wrong] === undefined ? 'missing' : 'not right'}.`;
  const line = raw as unknown as Line;
  if ((line.type === 'start') !== (place === 0)) return place ? 'only the first line is a start.' : 'the first line is a start.';
  if (line.t < t) return 'it is earlier than the line before it.';
  if (line.type === 'start') {
    const kinds = allPhases(line.phases).map(phase => phase.kind);
    const twice = kinds.find((kind, at) => kinds.indexOf(kind) !== at);
    if (twice !== undefined) return `two phases are of the kind "${twice}".`;
    const there = new Set<string>();
    for (const thing of [...blocksOf(line.blocks), ...line.things]) {
      const wrong = wrongThing(thing) ?? (there.has(keyOf(thing)) ? `${keyOf(thing)} is there twice.` : undefined);
      if (wrong) return wrong;
      there.add(keyOf(thing));
    }
    return undefined;
  }
  if (line.of !== undefined && line.of >= place) return 'the line it is of is not before it.';
  switch (line.type) {
    case 'told': case 'think': case 'write': case 'act':
      return entered.has(line.who) ? undefined : `no mind ${line.who} has entered.`;
    case 'enter':
      return wrongThing(line.thing) ?? (thingOf(things, line.thing) && `${keyOf(line.thing)} is there already.`);
    case 'effect':
      return line.thing && !thingOf(things, line.thing) ? `${keyOf(line.thing)} is not there.` : undefined;
    case 'exit':
      return !thingOf(things, line.thing) ? `${keyOf(line.thing)} is not there.` : line.thing.what === STAGE.what ? 'the stage never exits.' : undefined;
    case 'change': {
      if (!thingOf(things, line.thing)) return `${keyOf(line.thing)} is not there.`;
      const leaves = line.thing.what === BLOCK && 'at' in line.thing && line.now.at === null;
      if ('what' in line.now || ('id' in line.now && !leaves)) return 'a thing stays what it is, and keeps its id.';
      if (leaves && !id(line.now.id)) return 'a block that leaves the grid gets an id.';
      const wrong = wrongProperty(line.thing.what, line.now, true);
      if (wrong) return `the "${wrong}" of ${keyOf(line.thing)} is not right.`;
      return line.thing.what === STAGE.what && typeof line.now.phase === 'string' && !phases.has(line.now.phase) ? `the start has no phase "${line.now.phase}".` : undefined;
    }
  }
}

/** Checks a record as it grows: each line against all it took before. A line that is refused is not taken. */
export function checking(): { readonly length: number; readonly things: ReadonlyMap<string, ThingState>; take(raw: unknown): Line } {
  const before: Before = { t: 0, things: new Map(), entered: new Set(), phases: new Set() };
  let length = 0;
  return {
    get length() { return length; },
    get things() { return before.things; },
    take(raw) {
      const wrong = wrongLine(raw, length, before);
      if (wrong) throw new Error(`Line ${length}${read(raw) && text(raw.type) ? ` (${raw.type})` : ''}: ${wrong}`);
      const sound = raw as Line;
      take(before.things, sound);
      before.t = sound.t;
      if (sound.type === 'start') before.phases = new Set(allPhases(sound.phases).map(phase => phase.kind));
      for (const thing of sound.type === 'start' ? sound.things : sound.type === 'enter' ? [sound.thing] : []) if (isMind(thing.what)) before.entered.add(thing.id);
      length++;
      return sound;
    },
  };
}

export function checked(raw: unknown): Line[] {
  if (!Array.isArray(raw) || !raw.length) throw new Error('A record is a list of lines, and its first line is a start.');
  const sound = checking();
  for (const line of raw) sound.take(line);
  return raw;
}
