// The record tools: what an AI that answers a lens's question with `reads` may look up in the scene, read-only. All
// in the script's words (readThrough, spineOf, seamsOf), every line by its number in the record, compact enough to
// zoom in: the spine of a stretch, its lines by a filter, a search, and counts on the same filter.

import { memberOf } from '@jacklings/scene';
import { hasKinds, keyOf, take, type Line, type ThingState, type Things } from '@jacklings/record';
import { given, type Args, type LensScene, type Tool } from '@jacklings/host';
import type { Happened } from './script.ts';
import { readThrough, seamsOf, spineOf, type ReadLine } from './spine.ts';

type Read = Pick<LensScene, 'record' | 'looks' | 'compacted' | 'jacklings'>;

/** The kinds of lines a filter takes, each of the beats it holds. */
export const LINE_KINDS = {
  said: ['says', 'answers'], acts: ['does'], answers: ['is answered', 'is refused'], notices: ['notices'], writes: ['writes'], thinks: ['thinks', 'remembers less'],
  enters: ['wakes', 'wakes again', 'comes back', 'left', 'is gone'], kept: ['is kept', 'is announced', 'is shown'], phases: ['begins', 'goes on', 'ends'],
} as const satisfies Record<string, readonly Happened[]>;

export type LineKind = keyof typeof LINE_KINDS;

/** Which lines: `from` to `to` (lines of the record), of these jacklings, of these kinds, naming this kind of thing. */
export interface RecordFilter { from?: number; to?: number; who?: number[]; kinds?: LineKind[]; thing?: string }

/** Characters of one answer at most: what is left is asked for again, from where it stopped. */
const MOST = 20_000, HITS = 50, AROUND = 60;

const RANGE: Args = {
  from: { type: 'number', whole: true, min: 0, optional: true, about: 'The first line, by its number in the record.' },
  to: { type: 'number', whole: true, min: 0, optional: true, about: 'The last line, by its number in the record.' },
};

const FILTER: Args = {
  ...RANGE,
  who: { type: 'text', optional: true, about: 'Only lines of these jacklings, by name or number, separated by commas.' },
  kinds: { type: 'text', optional: true, about: `Only lines of these kinds, separated by commas: ${Object.keys(LINE_KINDS).join(', ')}.` },
  thing: { type: 'text', optional: true, about: 'Only lines whose words name this kind of thing (apple, rabbit, jackling), or where one comes, goes or changes.' },
};

/** The tools, as the AI is told them. */
export const RECORD_TOOLS: Record<'spine' | 'lines' | 'search' | 'count', Tool> = {
  spine: { about: 'The spine of the scene, or of a stretch of it: what was said, written and thought, who came and went, the phases, what the stage announced and kept, each by its line; between them one note of what a jackling did and was told. ¶ marks a line where the scene may be cut without cutting a talk.', args: RANGE },
  lines: { about: 'Lines of the record in full, by their numbers, as far as they pass the filter: a stretch, some jacklings, some kinds, a kind of thing.', args: FILTER },
  search: { about: `Where the record says a text (any case): the number of each line, with the words around it. At most ${HITS}.`, args: { text: { type: 'text', about: 'What to look for.' }, ...FILTER } },
  count: { about: 'How many lines pass the filter, in all and by jackling. With a thing: how many of that kind entered and left the stage, the most there at once and where, and how many at the end; jackling counts jacklings.', args: FILTER },
};

/** The filter as the tools take it, or why not. */
function filterOf(args: Record<string, unknown>, jacklings: Read['jacklings']): RecordFilter | string {
  const listed = (text: unknown) => String(text ?? '').split(',').map(one => one.trim()).filter(Boolean);
  const who: number[] = [];
  for (const one of listed(args.who)) {
    const member = jacklings.find(member => String(member.number) === one || member.name.toLowerCase() === one.toLowerCase());
    if (!member) return `There is no jackling "${one}": they are ${jacklings.map(member => `${member.number} ${member.name}`).join(', ')}.`;
    who.push(member.number);
  }
  const kinds = listed(args.kinds), wrong = kinds.find(kind => !Object.hasOwn(LINE_KINDS, kind));
  if (wrong) return `There is no kind "${wrong}": the kinds are ${Object.keys(LINE_KINDS).join(', ')}.`;
  const thing = String(args.thing ?? '').trim().toLowerCase();
  return { ...typeof args.from === 'number' && { from: args.from }, ...typeof args.to === 'number' && { to: args.to },
           ...who.length && { who }, ...kinds.length && { kinds: kinds as LineKind[] }, ...thing && { thing } };
}

const naming = (thing: string): RegExp => new RegExp(`\\b${thing.replace(/[^\p{L}\p{N} -]/gu, '')}(e?s)?\\b`, 'iu');

/** A thing is of a kind by what it is (item, creature, jackling), or by its kind where what it is has kinds (apple, rabbit). */
const isOf = (thing: Pick<ThingState, 'what' | 'kind'>, kind: string): boolean =>
  thing.what.toLowerCase() === kind || (hasKinds(thing.what) && String(thing.kind ?? '').toLowerCase() === kind);

/** The keys of every thing of a kind the record has. */
function keysOf(record: readonly Line[], kind: string): Set<string> {
  const keys = new Set<string>();
  for (const line of record)
    for (const thing of line.type === 'start' ? line.things : line.type === 'enter' ? [line.thing] : [])
      if (isOf(thing, kind)) keys.add(keyOf(thing));
  return keys;
}

/** Whether a line is of one of these things coming, going or changing. */
const ofThing = (line: Line | undefined, keys: ReadonlySet<string>): boolean =>
  !!line && (line.type === 'enter' || line.type === 'change' || line.type === 'exit') && keys.has(keyOf(line.thing));

/** The lines of the scene, in the script's words, that pass the filter. */
export function filtered(scene: Read, filter: RecordFilter, lines: readonly ReadLine[] = readThrough(scene)): ReadLine[] {
  const { from = 0, to = Infinity, who, kinds, thing } = filter, named = thing ? naming(thing) : null, keys = thing ? keysOf(scene.record, thing) : new Set<string>();
  const happened = kinds ? new Set<Happened>(kinds.flatMap(kind => LINE_KINDS[kind])) : null;
  return lines.filter(line => line.number >= from && line.number <= to
    && (!who || (line.who !== undefined && who.includes(line.who)))
    && (!happened || (!!line.beat && happened.has(line.beat.happened)))
    && (!thing || named!.test(line.beat ? `${line.beat.word ?? ''} ${line.beat.text}` : line.text) || ofThing(scene.record[line.number], keys)));
}

/** Of a kind of thing: how many were there at the start of the stretch `from` to `to`, entered and left the stage in
 *  it, the most there at once and at which line first, and how many at its end. */
export function thingCount(record: readonly Line[], thing: string, from = 0, to = record.length - 1): { start: number; entered: number; left: number; most: number; at: number | null; end: number } {
  const things: Things = new Map(), is = (key: string) => { const one = things.get(key); return !!one && isOf(one, thing); };
  let there = 0, start = 0, entered = 0, left = 0, most = 0, at: number | null = null;
  for (const [number, line] of record.entries()) {
    if (number > to) break;
    const before = new Set([...things.keys()].filter(is));
    take(things, line);
    const now = [...things.keys()].filter(is), came = now.filter(key => !before.has(key)).length, went = before.size - (now.length - came);
    if (number < from) { there = now.length; continue; }
    if (line.type === 'start') start = now.length;
    else {
      if (number === from) start = there;
      entered += came;
      left += went;
    }
    there = now.length;
    if (there > most) { most = there; at = number; }
  }
  return { start, entered, left, most, at, end: there };
}

/** Texts up to MOST characters, and what is left said in one line. */
function capped(texts: readonly { number: number; text: string }[], none: string): string {
  const shown: string[] = [];
  let size = 0;
  for (const [i, one] of texts.entries()) {
    if (size + one.text.length > MOST && shown.length) return [...shown, `… ${texts.length - i} more: ask again from ${one.number}.`].join('\n');
    shown.push(one.text);
    size += one.text.length + 1;
  }
  return shown.length ? shown.join('\n') : none;
}

/** The record tools of a scene: each answers in words, never throws. */
export function recordTools(scene: Read): { tools: Record<string, Tool>; act(name: string, raw: unknown): string } {
  const all = readThrough(scene), spine = spineOf(scene), seams = new Set(seamsOf(scene));
  const called = (who: number) => `${memberOf(scene.jacklings, who).name} (${who})`;
  const does: Record<keyof typeof RECORD_TOOLS, (args: Record<string, unknown>, filter: RecordFilter) => string> = {
    spine: (_, { from = 0, to = Infinity }) => capped(spine.filter(line => line.number >= from && line.number <= to)
      .map(line => ({ number: line.number, text: `${seams.has(line.number) && line.to === undefined ? '¶ ' : ''}${line.text}` })), 'Nothing happened there.'),
    lines: (_, filter) => capped(filtered(scene, filter, all), 'No line passes that.'),
    search: ({ text }, filter) => {
      const looked = String(text).toLowerCase();
      const hits = filtered(scene, filter, all).filter(line => line.text.toLowerCase().includes(looked));
      const shown = hits.slice(0, HITS).map(line => {
        const at = line.text.toLowerCase().indexOf(looked), start = Math.max(0, at - AROUND), end = at + looked.length + AROUND;
        return `${start ? `[${line.number}] …` : ''}${line.text.slice(start, end)}${end < line.text.length ? '…' : ''}`;
      });
      return hits.length ? [...shown, ...hits.length > HITS ? [`… ${hits.length - HITS} more: narrow the filter.`] : []].join('\n') : `The record never says "${String(text)}" there.`;
    },
    count: (_, filter) => {
      const lines = filtered(scene, filter, all), by = new Map<number | undefined, number>();
      for (const line of lines) by.set(line.who, (by.get(line.who) ?? 0) + 1);
      const per = [...by].filter(([who]) => who !== undefined).sort(([one], [other]) => one! - other!).map(([who, n]) => `${called(who!)} ${n}`);
      const nobody = by.get(undefined);
      const said = [`Lines: ${lines.length}${per.length || nobody ? ` (${[...per, ...nobody ? [`the stage ${nobody}`] : []].join(', ')})` : ''}.`];
      if (filter.thing) {
        const { start, entered, left, most, at, end } = thingCount(scene.record, filter.thing, filter.from, filter.to);
        said.push(`${filter.thing}: ${start} there at the start, ${entered} entered, ${left} left; most at once ${most}${at === null ? '' : `, first at [${at}]`}; ${end} at the end.`);
      }
      return said.join('\n');
    },
  };
  return {
    tools: RECORD_TOOLS,
    act(name, raw) {
      if (!Object.hasOwn(does, name)) return `There is no tool "${name}".`;
      const tool = RECORD_TOOLS[name as keyof typeof RECORD_TOOLS], args = given(tool.args, raw);
      if (typeof args === 'string') return args;
      const filter = filterOf(args, scene.jacklings);
      return typeof filter === 'string' ? filter : does[name as keyof typeof RECORD_TOOLS](args, filter);
    },
  };
}

