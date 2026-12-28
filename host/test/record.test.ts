// The owner's cases of a record, written through the host interface: a stage behind the wire, an
// engine in front of it, JSON in between. What comes out is a sound record, and line for line the case.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { STAGE, answerOf, checked, jackling, jacklingsOf, toldOf, viewedAfter, type Line } from '@jacklings/record';
import { HEARD_BY_TWO, TIED_VOTE, THROW_CAUGHT, VOLCANO_ON_A_TIMER } from '../../record/test/cases.ts';
import { guest } from '../src/guest.ts';
import { hostEnd } from '../src/hosted.ts';
import type { StageDefinition } from '../src/stage.ts';
import { engine } from './engine.ts';
import { TOLD, imposter, island, orchard } from './stages.ts';

const wired = (definition: StageDefinition): StageDefinition => {
  const end = hostEnd();
  return end.open(guest({ default: definition }, [], end.receive)).stage!;
};

function scene(definition: StageDefinition, name: string, places: Record<number, [number, number, number]>, chosen = {}) {
  const playing = engine(wired(definition), chosen, 7, Object.entries(places).map(([id, at]) => ({ id: Number(id), role: 'jackling', prompt: JSON.stringify(at) })));
  playing.start(name);
  return playing;
}

/** To the second, and from the line after the waking: there a case tells of nothing, and the engine of the line each entered with. */
const after = (lines: readonly Line[], woken: number) => lines.slice(1 + 2 * woken).map(line => ({ ...line, t: Math.round(line.t) }));

test('a throw that is caught: the block\'s way, what the catcher is told and the thrower\'s answer are of the act, the answer last', () => {
  const { lines, act, pass } = scene(island, 'island', { 1: [0, 0, 0], 3: [2, 0, 0] }, { blocks: 1 });
  pass(7);
  act(1, 'throw', { direction: 90, angle: 45, power: 1 });
  pass(2);
  act(3, 'put', { direction: 'east' });
  assert.deepEqual(after(checked(lines), 2), after(THROW_CAUGHT, 2));
  assert.deepEqual(lines[0], { ...THROW_CAUGHT[0], settings: { blocks: 1 } });
  assert.deepEqual([lines[1], lines[2]], [{ t: 0, type: 'enter', thing: { ...jackling(1), status: 'alive', at: [0, 0, 0] } }, { t: 0, type: 'told', who: 1, text: 'You wake up.', of: 1 }]);
  assert.equal(answerOf(lines, 5)!.number, 8);
});

test('a say heard by two: each is told in its own words, of the act; what a mind thinks and writes is nobody\'s but the engine\'s to write', () => {
  const { lines, act, thinks, writes, pass } = scene(island, 'island', { 1: [0, 0, 0], 2: [1, 0, 0], 3: [0, 1, 0], 4: [30, 30, 0] });
  pass(4);
  thinks(1, 'Somebody may be near.');
  pass(1);
  act(1, 'say', { text: 'Anyone here?' });
  pass(3);
  writes(1, 'I asked, and now I wait.');
  assert.deepEqual(after(checked(lines), 4), after(HEARD_BY_TWO, 4));
  assert.deepEqual(toldOf(lines, 10).map(told => told.line.who), [2, 3, 1]);
});

test('a vote entered by a bell: secret ballots of secret acts, a closing of the line the vote entered with, a tie and one voted out of the closing', () => {
  const { lines, act, pass } = scene(imposter, 'imposter', { 1: [1, 0, 0], 2: [0, 1, 0], 3: [-1, 0, 0], 4: [0, -1, 0] });
  const votes = (...ballots: [by: number, chosen: number][]) => { for (const [by, chosen] of ballots) { pass(10); act(by, 'vote', { for: chosen }); } };
  pass(590);
  act(1, 'ring');
  votes([1, 2], [2, 3], [3, 2], [4, 3]);
  pass(20);
  votes([1, 3], [4, 3]);
  pass(41);
  assert.deepEqual(after(checked(lines), 4), after(TIED_VOTE.slice(0, -2), 4));

  pass(1);
  assert.deepEqual(after(checked(lines).slice(0, 36), 4), after(TIED_VOTE.slice(0, -1), 4), 'the stage says the phase is done');
  const before = viewedAfter(lines, 34), then = viewedAfter(lines, 35);
  assert.deepEqual([before.revealed, [...before.things.keys()].filter(key => key.startsWith('ballot')).length, then.revealed, [...then.things.keys()].filter(key => key.startsWith('ballot')).length], [false, 0, true, 6]);
});

test('a timer\'s lines are of the cause in force when it was set: none before the start, the line a stage opened with `because` after it', () => {
  const { lines, pass } = scene(orchard, 'orchard', { 1: [5, 0, 0] });
  pass(200);
  assert.deepEqual(after(checked(lines), 1), after(VOLCANO_ON_A_TIMER, 1));
  assert.deepEqual(lines.map(line => (line.type === 'start' ? undefined : line.of)), [undefined, undefined, 1, undefined, 3, 3, 5, 6, 6, 8, 8, undefined]);
});

test('a wake, a rest, a death and a new jackling where the dead one was, then its leaving, and one after it', () => {
  const { lines, start, act, writes, stirs, pass } = engine(wired(island), {}, 7, [{ role: 'jackling', told: 'You wake up on a small island.' }]);
  start('island');
  pass(40);
  writes(1, 'I rest a while.');
  pass(300);
  assert.equal(stirs(1), 'You are at (0, 0).');
  pass(60);
  assert.equal(act(1, 'eat'), 'The mushroom was poisonous. You die.');
  pass(100);
  assert.equal(act(2, 'leave'), '');
  const one = jackling(1), two = jackling(2), three = jackling(3);
  assert.deepEqual(checked(lines).slice(1), [
    { t: 0, type: 'enter', thing: { ...one, status: 'alive', at: [0, 0, 0] } },
    { t: 0, type: 'told', who: 1, text: 'You wake up on a small island.', of: 1 },
    { t: 40, type: 'write', who: 1, text: 'I rest a while.' },
    { t: 340, type: 'told', who: 1, text: 'You are at (0, 0).' },
    { t: 400, type: 'act', who: 1, tool: 'eat', args: {} },
    { t: 400, type: 'change', thing: one, now: { status: 'dead' }, of: 5 },
    { t: 400, type: 'exit', thing: one, of: 5 },
    { t: 400, type: 'enter', thing: { ...two, status: 'alive', at: [0, 0, 0] }, of: 5 },
    { t: 400, type: 'told', who: 2, text: 'You wake up.', of: 8 },
    { t: 400, type: 'told', who: 1, text: 'The mushroom was poisonous. You die.', of: 5 },
    { t: 500, type: 'act', who: 2, tool: 'leave', args: {} },
    { t: 500, type: 'exit', thing: two, of: 11 },
    { t: 500, type: 'enter', thing: { ...three, status: 'alive', at: [0, 0, 0] }, of: 11 },
    { t: 500, type: 'told', who: 3, text: 'You wake up.', of: 13 },
  ]);
  assert.deepEqual(jacklingsOf(lines), [{ id: 1, entered: 1, died: 6, left: 7 }, { id: 2, entered: 8, left: 12 }, { id: 3, entered: 13 }]);
});

test('phases are lines of the same record: each begins of what ended the one before, tells what it tells, and the last ends the scene', () => {
  const { lines, ends, thinks, writes, pass } = scene(island, 'island', { 1: [0, 0, 0] });
  pass(600);
  ends('time', 'The time is up.');
  pass(5);
  ends('hand', 'Ended by hand.');
  pass(6);
  thinks(1, 'They ask about the trees.', 6);
  writes(1, 'I wanted to know how many trees there are.', 6);
  ends('empty', 'Nobody is left.');
  assert.deepEqual(checked(lines).slice(3), [
    { t: 600, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'The time is up.' } },
    { t: 600, type: 'told', who: 1, text: TOLD.epilogue, of: 3 },
    { t: 605, type: 'change', thing: STAGE, now: { phase: 'interview', why: 'Ended by hand.' } },
    { t: 605, type: 'told', who: 1, text: TOLD.interview, of: 5 },
    { t: 611, type: 'think', who: 1, text: 'They ask about the trees.', of: 6 },
    { t: 611, type: 'write', who: 1, text: 'I wanted to know how many trees there are.', of: 6 },
    { t: 611, type: 'change', thing: STAGE, now: { ended: 'It is over.' } },
  ]);
});

test('what would make the record unsound is refused where the stage writes it, and nothing of it is kept', () => {
  assert.throws(() => engine(wired(imposter)).stage.act(1, 'ring', {}, 0), /Line 0 \(enter\): the first line is a start\./);
});
