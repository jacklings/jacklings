// A record as it plays: what viewers see of it, what is staged at a moment, and what shows over a jackling.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { NO_LOOKS, type Looks } from '@jacklings/looks';
import { STAGE, jackling, sectioned, type Line, type ThingState } from '@jacklings/record';
import { jacklingLook, type Member } from '@jacklings/scene';
import { aboveAt, lastDoing } from '../src/above.ts';
import { pinsAt } from '../src/pinned.ts';
import { Playback } from '../src/playback.ts';
import { staging } from '../src/staged.ts';
import { RecordMoments } from '../src/timeline.ts';

/** The members of a scene of these jacklings, each playing the first actor. */
const members = (...numbers: number[]): Member[] => numbers.map(number => ({ number, name: `Jackling ${number}`, actor: 0, role: '', model: '', look: jacklingLook(`Jackling ${number}`) }));

const start = (things: ThingState[], blocks: ThingState[] = []): Line => ({ t: 0, type: 'start', stage: 'test', settings: {}, cast: [], saving: 'medium', minutes: 60, seed: 0, began: 0, things, blocks: sectioned(blocks),
  phases: [{ kind: 'play', most: 60 }, { kind: 'epilogue', most: 60, reveals: true }, { kind: 'interview', most: 60 }] });

test('a secret is kept from viewers until a phase that reveals begins, and then all of it is seen', () => {
  const playback = new Playback();
  playback.add([
    start([{ what: 'jackling', id: 1, at: [0, 0, 0] }, { what: 'jackling', id: 2, at: [1, 0, 0] }]),
    { t: 1, type: 'told', who: 1, text: 'The word is: Lighthouse.', secret: true },
    { t: 1, type: 'enter', thing: { what: 'word', id: 'w', text: 'lighthouse' }, secret: true },
    { t: 2, type: 'act', who: 2, tool: 'say', args: { text: 'lighthouses?' } },
  ]);
  const before = playback.at(2.5);
  assert.equal(before.revealed, false);
  assert.equal(before.things.has('word w'), false);
  assert.equal(playback.sees(playback.lines[1]!), false);
  assert.equal(playback.sees(playback.lines[3]!), true);
  playback.add([{ t: 3, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'The imposter has won.' } }]);
  const after = playback.at(3);
  assert.equal(after.revealed, true);
  assert.equal(after.things.has('word w'), true);
  assert.equal(playback.sees(playback.lines[1]!), true);
  assert.equal(playback.at(2).things.has('word w'), false, 'going back, the secret is kept again');
});

const looks: Looks = {
  ...NO_LOOKS,
  blocks: { stone: { colour: '#888' }, grass: { colour: '#3a3' } },
  items: { apple: { colour: '#fff' } },
  acts: { place: { icon: 'box', holds: 'hammer', moves: 'push' }, walk: { icon: 'footprints', moves: 'jump' }, name: { icon: 'tag' } },
};
const record: Line[] = [
  start([{ what: 'jackling', id: 1, at: [0, 0, 1] }], [{ what: 'block', kind: 'grass', at: [0, 0, 0] }, { what: 'block', kind: 'grass', at: [1, 0, 0] }]),
  { t: 1, type: 'act', who: 1, tool: 'place', args: {} },
  { t: 1, type: 'enter', thing: { what: 'block', kind: 'stone', at: [1, 0, 1] }, of: 1 },
  { t: 1, type: 'exit', thing: { what: 'block', at: [0, 0, 0] }, of: 1 },
  { t: 2, type: 'act', who: 1, tool: 'name', args: {} },
  { t: 2, type: 'change', thing: jackling(1), now: { name: 'Me' }, of: 4 },
  { t: 3, type: 'act', who: 1, tool: 'walk', args: {} },
  { t: 4, type: 'change', thing: { what: 'block', at: [1, 0, 1] }, now: { at: [2, 0, 1] }, over: 2, of: 4 },
];

test('what is staged at a moment is the things viewers see, by their looks; what did not change stays the same list', () => {
  const playback = new Playback(), stage = staging(looks, () => members(1));
  playback.add(record);
  const blocks = (seconds: number) => stage(playback.at(seconds).things, playback.at(seconds).going).blocks.map(block => `${block.at} ${block.worn.colour}`).sort();
  assert.deepEqual(blocks(0), ['0,0,0 #3a3', '1,0,0 #3a3']);
  const first = stage(playback.at(0).things).blocks;
  assert.equal(stage(playback.at(0).things).blocks, first, 'blocks that did not change are the same list');
  assert.deepEqual(blocks(1), ['1,0,0 #3a3', '1,0,1 #888']);
  const named = stage(playback.at(2).things).jacklings[0]!;
  assert.equal(named.name, 'Me');
  assert.equal(stage(playback.at(3).things).blocks, stage(playback.at(3).things).blocks);
  const moving = stage(playback.at(5).things, playback.at(5).going);
  assert.deepEqual(moving.moved.map(one => [one.key, one.whole, one.route, one.until]), [['block 2,0,1', true, [[1.5, 0.5, 1.5], [2.5, 0.5, 1.5]], 6]], 'a change that takes its time is on its way');
  assert.ok(!moving.blocks.some(block => String(block.at) === '2,0,1'));
  assert.deepEqual(blocks(7), ['1,0,0 #3a3', '2,0,1 #888']);
  assert.deepEqual(blocks(0), ['0,0,0 #3a3', '1,0,0 #3a3'], 'going back folds the record anew');
  assert.equal(playback.lineAt(2.5), 5);
  assert.equal(playback.length, 4);
});

test('a thing whose look draws a jackling\'s figure is staged as that jackling, from the record and the members alone: also once it left', () => {
  const playback = new Playback(), corpse = { figure: 'of', lying: true };
  playback.jacklings = members(1, 2);
  const stage = staging({ ...looks, items: { corpse, sleeper: { colour: '#fff', states: [{ when: { is: 'asleep' }, lying: true }] } } }, () => playback.jacklings);
  playback.add([
    start([{ what: 'jackling', id: 1, at: [0, 0, 1] }, { what: 'jackling', id: 2, at: [1, 0, 1] }], [{ what: 'block', kind: 'grass', at: [0, 0, 0] }]),
    { t: 4, type: 'change', thing: jackling(1), now: { status: 'dead', why: 'drowned' } },
    { t: 4, type: 'exit', thing: jackling(1) },
    { t: 4, type: 'enter', thing: { what: 'item', id: 1, kind: 'corpse', at: [0, 0, 1], of: 1, died: 'drowned' } },
    { t: 4, type: 'enter', thing: { what: 'item', id: 2, kind: 'corpse', at: [1, 0, 1], of: 9 } },
    { t: 4, type: 'enter', thing: { what: 'item', id: 3, kind: 'sleeper', at: [2, 0, 1], asleep: true } },
  ]);
  const staged = stage(playback.at(5).things);
  assert.deepEqual(staged.jacklings.map(one => one.id), [2]);
  assert.deepEqual(staged.figures.map(one => [one.key, one.figure, one.worn.lying]), [['item 1', 1, true]], 'of no member, it is no figure');
  assert.equal(playback.member(1).look, playback.jacklings[0]!.look, 'its look is the scene\'s, though it left');
  assert.deepEqual(staged.items.map(one => [one.key, one.worn.lying]), [['item 3', true]], 'lying is look data, in a state too');
  assert.equal(staged.jacklings[0]!.worn.lying, undefined, 'a jackling lies only where its look says');
});

test('a host with a place stands among the jacklings, in its own look; one without is not staged', () => {
  const playback = new Playback(), host = (id: number, more: object = {}): Line => ({ t: 1, type: 'enter', thing: { what: 'host', id, name: 'Interviewer', setting: 'interviewer', ...more } });
  playback.jacklings = members(1, 2, 3);
  playback.add([start([{ what: 'jackling', id: 1, at: [0, 0, 1] }]), host(2), host(3, { at: [1, 0, 1], turn: 90 })]);
  const staged = staging(looks, () => playback.jacklings)(playback.at(2).things);
  assert.deepEqual(staged.jacklings.map(one => [one.id, one.figure, one.dead]), [[1, 1, false], [3, 3, false]]);
  assert.deepEqual(staged.figures, []);
});

test('a jackling sits by the fact its look names, as high as it says, and stands without one', () => {
  const playback = new Playback();
  playback.jacklings = members(1);
  const stage = staging({ ...looks, jackling: { sits: 'sits' } }, () => playback.jacklings), sits = (seconds: number) => stage(playback.at(seconds).things).jacklings[0]!.drawn.sits;
  playback.add([
    start([{ what: 'jackling', id: 1, at: [0, 0, 1] }], [{ what: 'block', kind: 'grass', at: [0, 0, 0] }]),
    { t: 2, type: 'change', thing: jackling(1), now: { sits: 0.375 } },
    { t: 4, type: 'change', thing: jackling(1), now: { sits: null } },
    { t: 6, type: 'change', thing: jackling(1), now: { sits: 0 } },
  ]);
  assert.deepEqual([1, 3, 5, 7].map(sits), [undefined, 0.375, undefined, 0]);
});

test('a stage pins its facts over the scene as they are at each moment, a text or a number, and nothing for one that is missing, empty or something else', () => {
  const playback = new Playback(), pinned = ['word', 'day', 'open', 'order'].map(fact => ({ fact, label: fact }));
  playback.add([
    start([], []),
    { t: 2, type: 'change', thing: STAGE, now: { word: 'honey', open: true, order: [1, 2] } },
    { t: 4, type: 'change', thing: STAGE, now: { word: ' ', day: 0 } },
    { t: 6, type: 'change', thing: STAGE, now: { word: 'bee', day: 1.5 } },
  ]);
  const pins = (seconds: number) => pinsAt({ ...looks, stage: { pinned } }, playback.at(seconds).things).map(({ label, value }) => `${label} ${value}`);
  assert.deepEqual([1, 3, 5, 7, 3].map(pins), [[], ['word honey'], ['day 0'], ['word bee', 'day 1.5'], ['word honey']]);
  assert.deepEqual(pinsAt(looks, playback.at(7).things), [], 'a scene whose stage pins nothing shows nothing');
});

test('over a jackling shows what it does lately: the shape its act holds, and a move only where the stage changed something', () => {
  const playback = new Playback();
  playback.add(record);
  const above = (number: number, seconds: number) => { playback.at(seconds); return aboveAt(playback, looks, number, seconds, () => false); };
  assert.deepEqual(above(3, 1.5).get(1)?.act, { tool: 'place', number: 1, t: record[1]!.t, holds: 'hammer', moves: 'push' });
  assert.deepEqual(above(6, 3.2).get(1), { act: { tool: 'walk', number: 6, t: record[6]!.t }, doing: 'footprints' }, 'the stage did nothing of it: nothing moves');
  assert.equal(above(6, 30).size, 0, 'long after, nothing shows');
  assert.deepEqual([...lastDoing(playback, 6)], [[1, 'walk']]);
});

test('each phase that begins is marked, and the end; the interview\'s answers stand on no moment', () => {
  const playback = new Playback(), moments = new RecordMoments();
  playback.jacklings = members(1, 2);
  playback.add([
    start([{ what: 'jackling', id: 1, at: [0, 0, 0] }, { what: 'jackling', id: 2, at: [1, 0, 0] }]),
    { t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } },
    { t: 4, type: 'change', thing: { what: 'jackling', id: 1 }, now: { at: [0, 0, -1], status: 'dead', why: 'drowned' }, path: [[0, 0, 0], [0, 0, -1]] },
  ]);
  moments.grow(playback, NO_LOOKS);
  assert.deepEqual(moments.list.map(({ t, kind }) => [t, kind]), [[0, 'stage'], [4, 'death']]);
  playback.add([
    { t: 10, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'Time is up.' } },
    { t: 40, type: 'change', thing: STAGE, now: { phase: 'interview', why: 'Time is up.' } },
    { t: 40, type: 'told', who: 2, text: 'What did you want?', of: 7 },
    { t: 43, type: 'write', who: 2, text: 'Water.' },
    { t: 43, type: 'change', thing: STAGE, now: { ended: 'Everyone said goodbye.' } },
  ]);
  moments.grow(playback, NO_LOOKS);
  assert.deepEqual(moments.list.map(({ t, kind, text }) => [t, kind, text]), [
    [0, 'stage', 'The play begins'], [4, 'death', 'Jackling 1 died'], [10, 'stage', 'The epilogue begins'], [40, 'stage', 'The interview begins'], [43, 'stage', 'The scene ends']]);
  assert.equal(playback.at(43).things.get('jackling 1')?.status, 'dead');
});

test('what the stage highlights is marked: an act it names, with its answer, and an effect it names; nothing else it did', () => {
  const playback = new Playback(), moments = new RecordMoments();
  playback.jacklings = members(1, 2);
  playback.add([
    start([{ what: 'jackling', id: 1, at: [0, 0, 0] }]),
    { t: 1, type: 'act', who: 1, tool: 'ring', args: {} }, { t: 1, type: 'told', who: 1, text: 'You ring the bell.', of: 1 },
    { t: 2, type: 'act', who: 1, tool: 'walk', args: {} },
    { t: 3, type: 'effect', what: 'rings', text: 'The bell rings.' }, { t: 4, type: 'effect', what: 'sparks' },
  ]);
  moments.grow(playback, { ...looks, highlights: { acts: ['ring'], effects: ['rings'] } });
  assert.deepEqual(moments.list.map(({ t, kind, text }) => [t, kind, text]), [[1, 'act', 'Jackling 1 · ring: You ring the bell.'], [3, 'stage', 'The bell rings.']]);
});

test('the phases to come are the rest of the scene\'s line and the phase that waits; one the rules begin is none, and a scene that is over has only those that came', () => {
  const playback = new Playback(), kinds = (seconds: number, grows: boolean) => playback.comingAfter(seconds, grows).map(phase => phase.kind);
  const begins = (t: number, phase: string, more = {}): Line => ({ t, type: 'change', thing: STAGE, now: { phase, ...more } });
  playback.add([
    { ...start([]), phases: [{ kind: 'play', phases: [{ kind: 'meeting' }] }, { kind: 'epilogue' }, { kind: 'interview' }] } as Line,
    begins(0, 'play'), begins(10, 'meeting'),
  ]);
  assert.deepEqual(kinds(5, true), ['epilogue', 'interview'], 'a meeting is not told ahead');
  assert.deepEqual(kinds(10, true), ['play', 'epilogue', 'interview']);
  playback.add([begins(20, 'play', { left: 30 }), begins(30, 'epilogue')]);
  assert.deepEqual(kinds(30, true), ['interview']);
  assert.deepEqual(kinds(10, false), ['play', 'epilogue']);
  assert.deepEqual(kinds(30, false), []);
});
