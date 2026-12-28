// A sound record is taken as it is; one that is not is refused with the line and what is wrong.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { STAGE, checked, checking, jackling, keyOf, type Line } from '../src/index.ts';
import { CASES, PHASES, THROW_CAUGHT } from './cases.ts';

test('every case of the owner is a sound record, also after it was a file', () => {
  for (const [name, lines] of Object.entries(CASES)) {
    assert.equal(checked(lines), lines, name);
    assert.deepEqual(checked(JSON.parse(JSON.stringify(lines))), lines, name);
  }
});

const START: Line = { type: 'start', t: 0, stage: 'island', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: PHASES, seed: 1, began: 0, blocks: [], things: [{ what: 'block', at: [0, 0, 0] }] };
const ENTER: Line = { t: 1, type: 'enter', thing: { ...jackling(1), status: 'alive' } };
/** The block of the start, in the grid: known by its position. */
const GRID = { what: 'block', at: [0, 0, 0] as [number, number, number] };

const refused = (lines: unknown, message: string) => assert.throws(() => checked(lines), { message });

test('what is no list of lines that begins with a start is no record', () => {
  refused(null, 'A record is a list of lines, and its first line is a start.');
  refused([], 'A record is a list of lines, and its first line is a start.');
  refused([ENTER], 'Line 0 (enter): the first line is a start.');
  refused([START, START], 'Line 1 (start): only the first line is a start.');
});

test('a line of no known type, with a field it has not, or without one it needs, is refused', () => {
  refused([START, { t: 1, type: 'fact', what: 'said' }], 'Line 1 (fact): a record has no such line.');
  refused([START, 'told'], 'Line 1: a record has no such line.');
  refused([START, { ...ENTER, source: 'world' }], 'Line 1 (enter): such a line has no "source".');
  refused([START, ENTER, { t: 1, type: 'told', who: 1 }], 'Line 2 (told): its "text" is missing.');
  refused([START, ENTER, { t: 1, type: 'told', who: 1, text: 'Hello.', secret: false }], 'Line 2 (told): its "secret" is not right.');
  refused([START, { t: 1, type: 'change', thing: { what: 'block', id: 'b1' }, now: {}, path: [[0, 0]] }], 'Line 1 (change): its "path" is not right.');
  refused([{ ...START, t: 1 }], 'Line 0 (start): its "t" is not right.');
});

test('a line is of a line before it, and never earlier than the line before it', () => {
  refused([START, { ...ENTER, of: 1 }], 'Line 1 (enter): the line it is of is not before it.');
  refused([START, { ...ENTER, of: 0.5 }], 'Line 1 (enter): its "of" is not right.');
  refused([START, ENTER, { t: 0.5, type: 'think', who: 1, text: 'Hm.' }], 'Line 2 (think): it is earlier than the line before it.');
  assert.equal(checked([START, { ...ENTER, of: 0 }, { t: 1, type: 'think', who: 1, text: 'Hm.', of: 1 }]).length, 3);
});

test('only a thing that is there changes, exits or is shown with an effect, and none enters twice', () => {
  refused([START, { t: 1, type: 'change', thing: { what: 'block', id: 'b2' }, now: { at: [1, 0, 0] } }], 'Line 1 (change): block b2 is not there.');
  refused([START, { t: 1, type: 'exit', thing: GRID }, { t: 2, type: 'exit', thing: GRID }], 'Line 2 (exit): block 0,0,0 is not there.');
  refused([START, { t: 1, type: 'effect', what: 'sparkle', thing: { what: 'block', id: 'b9' } }], 'Line 1 (effect): block b9 is not there.');
  refused([START, { t: 1, type: 'enter', thing: GRID }], 'Line 1 (enter): block 0,0,0 is there already.');
  refused([{ ...START, things: [GRID, GRID] }], 'Line 0 (start): block 0,0,0 is there twice.');
  refused([{ ...START, things: [{ what: 'block', id: 1 }, { what: 'block', id: '1' }] }], 'Line 0 (start): block 1 is there twice.');
  refused([START, { t: 1, type: 'enter', thing: { what: 'tall grass', id: 'g1' } }], 'Line 1 (enter): a thing says what it is, in one word.');
  refused([START, { t: 1, type: 'enter', thing: { what: 'stage', id: 'two' } }], 'Line 1 (enter): there is one stage.');
  refused(JSON.parse('[{"type":"start","t":0,"stage":"island","settings":{},"cast":[],"saving":"medium","minutes":60,"phases":[{"kind":"play","most":60}],"seed":1,"began":0,"blocks":[],"things":[]},{"t":1,"type":"change","thing":{"what":"stage","id":"stage"},"now":{"__proto__":{"phase":7}}}]'), 'Line 1 (change): the "__proto__" of stage stage is not right.');
  refused([START, { t: 1, type: 'change', thing: STAGE, now: { phase: 3 } }], 'Line 1 (change): the "phase" of stage stage is not right.');
  refused([START, { t: 1, type: 'change', thing: STAGE, now: { phase: 'meeting' } }], 'Line 1 (change): the start has no phase "meeting".');
  refused([START, { t: 1, type: 'change', thing: STAGE, now: { phase: 'play', left: -1 } }], 'Line 1 (change): the "left" of stage stage is not right.');
  refused([{ ...START, phases: [{ kind: 'play', most: 60, phases: [{ kind: 'play', most: 10 }] }] }], 'Line 0 (start): two phases are of the kind "play".');
  const nested: Line[] = [{ ...START, phases: [{ kind: 'play', most: 60, phases: [{ kind: 'meeting', most: 10 }] }] }, { t: 1, type: 'change', thing: STAGE, now: { phase: 'meeting' } }, { t: 2, type: 'change', thing: STAGE, now: { phase: 'play', left: 58 } }];
  assert.equal(checked(nested), nested);
  assert.equal(checked([{ ...START, phases: [{ kind: 'epilogue', most: 60 }] }]).length, 1, 'a kind is only a name: no phase must be there');
  refused([{ ...START, phases: [{ kind: 'play', footage: true }] }], 'Line 0 (start): its "phases" is not right.');
  refused([{ ...START, phases: [] }], 'Line 0 (start): its "phases" is not right.');
  refused([START, { t: 1, type: 'exit', thing: STAGE }], 'Line 1 (exit): the stage never exits.');
  refused([START, { t: 1, type: 'enter', thing: { ...STAGE } }], 'Line 1 (enter): stage stage is there already.');
  assert.equal(checked([START, { t: 1, type: 'exit', thing: GRID }, { t: 2, type: 'enter', thing: GRID }]).length, 3);
});

test('a thing says what it is and keeps it; what the record reads of it is of the right kind', () => {
  refused([START, { t: 1, type: 'enter', thing: { id: 'b2' } }], 'Line 1 (enter): a thing says what it is, in one word.');
  refused([START, { t: 1, type: 'enter', thing: { what: 'block' } }], 'Line 1 (enter): a block in the grid has a position and no id, one out of it an id.');
  refused([START, { t: 1, type: 'enter', thing: { what: 'block', id: 'b2', at: [0, 0] } }], 'Line 1 (enter): the "at" of block b2 is not right.');
  refused([START, { t: 1, type: 'enter', thing: { what: 'jackling', id: 'one' } }], 'Line 1 (enter): the id of a jackling is its number.');
  refused([START, ENTER, { t: 2, type: 'change', thing: jackling(1), now: { status: 'gone' } }], 'Line 2 (change): the "status" of jackling 1 is not right.');
  refused([START, ENTER, { t: 2, type: 'change', thing: jackling(1), now: { status: null } }], 'Line 2 (change): the "status" of jackling 1 is not right.');
  refused([START, { t: 1, type: 'enter', thing: { ...jackling(1) } }], 'Line 1 (enter): the "status" of jackling 1 is not right.');
  refused([START, ENTER, { t: 2, type: 'change', thing: jackling(1), now: { status: 'dead', why: 7 } }], 'Line 2 (change): the "why" of jackling 1 is not right.');
  assert.equal(checked([START, ENTER, { t: 2, type: 'change', thing: jackling(1), now: { status: 'dead', why: 'It drowned.' } }]).length, 3);
  refused([START, { t: 1, type: 'change', thing: STAGE, now: { ended: true } }], 'Line 1 (change): the "ended" of stage stage is not right.');
  refused([START, { t: 1, type: 'change', thing: GRID, now: { what: 'item' } }], 'Line 1 (change): a thing stays what it is, and keeps its id.');
  refused([START, { t: 1, type: 'change', thing: { ...GRID, kind: 'grey' }, now: {} }], 'Line 1 (change): its "thing" is not right.');
  refused([START, { t: 1, type: 'change', thing: GRID, now: { at: null, heldBy: 1 } }], 'Line 1 (change): a block that leaves the grid gets an id.');
  assert.equal(checked([START, { t: 1, type: 'change', thing: GRID, now: { at: null, heldBy: 1, id: 'b1', status: 'a block may have any status' } }]).length, 2);
});

test('only a mind that has entered, a jackling or a host, is told anything, thinks, writes or acts: also after it left', () => {
  refused([START, { t: 1, type: 'told', who: 1, text: 'You wake up.' }], 'Line 1 (told): no mind 1 has entered.');
  refused([START, ENTER, { t: 2, type: 'act', who: 2, tool: 'look', args: {} }], 'Line 2 (act): no mind 2 has entered.');
  assert.equal(checked([START, { t: 1, type: 'enter', thing: { what: 'host', id: 2, name: 'Guide', setting: 'guide' } }, { t: 2, type: 'act', who: 2, tool: 'ask', args: {} }]).length, 3);
  refused([START, { t: 1, type: 'enter', thing: { what: 'host', id: 'guide' } }], 'Line 1 (enter): the id of a host is its number.');
  assert.equal(checked([START, ENTER, { t: 2, type: 'exit', thing: jackling(1) }, { t: 3, type: 'told', who: 1, text: 'What did you want?' }]).length, 4);
  assert.equal(checked([{ ...START, things: [{ ...jackling(4), status: 'alive' }] }, { t: 3, type: 'write', who: 4, text: 'Here from the start.' }]).length, 2);
});

test('the record is not changed by checking it', () => {
  const before = JSON.stringify(THROW_CAUGHT);
  checked(THROW_CAUGHT);
  assert.equal(JSON.stringify(THROW_CAUGHT), before);
});

test('a record is checked as it grows: each line against those before it, and one that is refused is not taken', () => {
  const sound = checking();
  assert.equal(sound.take(START), START);
  sound.take(ENTER);
  assert.throws(() => sound.take({ t: 2, type: 'exit', thing: jackling(9) }), { message: 'Line 2 (exit): jackling 9 is not there.' });
  assert.throws(() => sound.take({ t: 0.5, type: 'think', who: 1, text: 'Hm.' }), { message: 'Line 2 (think): it is earlier than the line before it.' });
  assert.deepEqual([sound.length, [...sound.things.keys()]], [2, [keyOf(STAGE), keyOf(GRID), 'jackling 1']]);
  sound.take({ t: 2, type: 'change', thing: jackling(1), now: { status: 'dead' }, of: 1 });
  assert.deepEqual([sound.length, sound.things.get('jackling 1')], [3, { ...jackling(1), status: 'dead' }]);
  assert.throws(() => checking().take(ENTER), { message: 'Line 0 (enter): the first line is a start.' });
});
