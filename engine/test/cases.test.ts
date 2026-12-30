// The owner's cases of a record, played on the engine itself: the host's fixture stages write them through the real scene.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StageDefinition } from '@jacklings/host';
import { STAGE, answerOf, checked, jackling, jacklingsOf, toldOf, viewedAfter, type Line, type Position } from '@jacklings/record';
import { TOLD, imposter, island, orchard } from '../../host/test/stages.ts';
import { HEARD_BY_TWO, TIED_VOTE, THROW_CAUGHT, VOLCANO_ON_A_TIMER } from '../../record/test/cases.ts';
import { played, type Playing } from '../src/test.ts';

type Wish = Omit<Playing, 'params'> & { settings?: Record<string, unknown> };
/** Each jackling enters where its prompt says, as the fixtures read it. */
const actors = (places: Position[], settings: Record<string, unknown> = {}): Playing['params'] =>
  ({ settings: { ...settings }, cast: places.map(at => ({ role: 'jackling', model: '', prompt: JSON.stringify(at), count: 1 })), saving: 'medium', minutes: 60 });

const scene = (definition: StageDefinition, places: Position[], { settings, ...playing }: Wish = {}) =>
  played(definition, { seed: 7, began: 1_800_000_000_000, ...playing, params: actors(places, settings) });

const scene4 = (definition: StageDefinition, playing: Wish = {}) => scene(definition, [[0, 0, 0], [1, 0, 0], [0, 1, 0], [30, 30, 0]], playing);

/** As the cases have it: they are pieces of a scene, and leave out the line that begins the first phase and what each jackling senses as it wakes (the fixtures sense where it is). */
function unbegun(lines: readonly Line[]): Line[] {
  const sensed = (line: Line) => line.type === 'told' && line.of !== undefined && lines[line.of]!.type === 'enter' && line.text.startsWith('You are at (');
  const left = lines.map((line, number) => number !== 1 && !sensed(line));
  const shift = (number: number) => left.slice(0, number).filter(kept => !kept).length;
  return lines.flatMap((line, number) => (!left[number] ? [] : [line.type !== 'start' && line.of !== undefined ? { ...line, of: line.of - shift(line.of) } : line]));
}

/** To the second, and from the line after the waking: there a case tells of nothing, and the engine of the line each entered with. */
const after = (lines: readonly Line[], woken: number) => lines.slice(1 + 2 * woken).map(line => ({ ...line, t: Math.round(line.t) }));

test('a throw that is caught: the block\'s way, what the catcher is told and the thrower\'s answer are of the act, the answer last', async () => {
  const { lines: begun, act, pass } = scene(island, [[0, 0, 0], [2, 0, 0]], { settings: { blocks: 1 } });
  pass(7);
  assert.equal(await act(1, 'throw', { direction: 90, angle: 45, power: 1 }), 'You threw the grey block. Someone else at (2, 0) caught it.');
  pass(2);
  assert.equal(await act(2, 'put', { direction: 'east' }), 'You put the grey block down.\nYou caught a grey block that someone threw.');
  const two = (line: Line): Line => JSON.parse(JSON.stringify(line).replaceAll('"who":3', '"who":2').replaceAll('"heldBy":3', '"heldBy":2')) as Line;
  const lines = unbegun(checked([...begun]));
  assert.deepEqual(after(lines, 2), after(THROW_CAUGHT.map(two), 2));
  assert.deepEqual([lines[1], lines[2]], [{ t: 0, type: 'enter', thing: { ...jackling(1), status: 'alive', at: [0, 0, 0] } }, { t: 0, type: 'told', who: 1, text: 'You wake up.', of: 1 }]);
  assert.equal(answerOf(lines, 5)!.number, 8);
});

test('a say heard by two: each is told in its own words, of the act; what a mind thinks and writes are lines of no cause', async () => {
  const { scene, lines: begun, act, pass } = scene4(island);
  pass(4);
  scene.fromMind(1, 'think', 'Somebody may be near.');
  pass(1);
  assert.equal(await act(1, 'say', { text: 'Anyone here?' }), 'You said it. 2 could hear you.');
  pass(3);
  scene.fromMind(1, 'write', 'I asked, and now I wait.');
  const lines = unbegun(checked([...begun]));
  assert.deepEqual(after(lines, 4), after(HEARD_BY_TWO, 4));
  assert.deepEqual(toldOf(lines, 10).map(told => told.line.who), [2, 3, 1]);
});

test('a vote entered by a bell: secret ballots of secret acts, a tie, and one voted out who leaves', async () => {
  const { scene, lines: begun, act, pass } = scene4(imposter, { settings: { minutes: 20 } });
  const votes = async (...ballots: [by: number, chosen: number][]) => { for (const [by, chosen] of ballots) { pass(10); await act(by, 'vote', { for: chosen }); } };
  pass(590);
  assert.equal(await act(1, 'ring'), '');
  await votes([1, 2], [2, 3], [3, 2], [4, 3]);
  pass(20);
  await votes([1, 3], [4, 3]);
  pass(40);
  assert.equal(await act(3, 'vote', { for: 1 }), 'You are not in this world.');
  pass(2);
  const lines = unbegun(checked([...begun]));
  assert.deepEqual(after(lines, 4).slice(0, 27), after(TIED_VOTE.slice(0, -1), 4));
  assert.deepEqual(jacklingsOf(lines).map(one => one.left !== undefined), [false, false, true, false]);
  const before = viewedAfter(lines, 34), then = viewedAfter(lines, 35), ballots = (things: ReadonlyMap<string, unknown>) => [...things.keys()].filter(key => key.startsWith('ballot')).length;
  assert.deepEqual([before.revealed, ballots(before.things), then.revealed, ballots(then.things)], [false, 0, true, 6]);
  scene.stop();
  scene.stop();
  assert.deepEqual(scene.ended, { why: 'It is over.', by: 'stage' });
});

test('a timer\'s lines are of the cause in force when it was set: none before the start, the line a stage opened with `because` after it', () => {
  const { lines: begun, pass } = scene(orchard, [[5, 0, 0]]);
  pass(200);
  const lines = unbegun(checked([...begun]));
  assert.deepEqual(after(lines, 1), after(VOLCANO_ON_A_TIMER, 1));
  assert.deepEqual(lines.map(line => (line.type === 'start' ? undefined : line.of)), [undefined, undefined, 1, undefined, 3, 3, 5, 6, 6, 8, 8, undefined]);
});

test('a wake, a rest, a death, a copy of the dead one where it was, of the death, its leaving, and the next of that', async () => {
  const { scene, lines: begun, act, rest, heard, pass } = played(island, { seed: 7, params: actors([[0, 0, 0]]) });
  pass(40);
  rest(1);
  pass(5);
  assert.deepEqual(heard(1), ['You are at (0, 0).']);
  pass(355);
  assert.equal(await act(1, 'eat'), 'The mushroom was poisonous. You die.');
  pass(60);
  assert.equal(await act(2, 'leave'), '');
  pass(0);
  const one = jackling(1), two = jackling(2), lines = unbegun(checked([...begun]));
  assert.deepEqual(lines.slice(1), [
    { t: 0, type: 'enter', thing: { ...one, status: 'alive', at: [0, 0, 0] } },
    { t: 0, type: 'told', who: 1, text: 'You wake up.', of: 1 },
    { t: 45, type: 'told', who: 1, text: 'You are at (0, 0).' },
    { t: 400, type: 'act', who: 1, tool: 'eat', args: {} },
    { t: 400, type: 'change', thing: one, now: { status: 'dead' }, of: 4 },
    { t: 400, type: 'exit', thing: one, of: 4 },
    { t: 400, type: 'enter', thing: { ...two, status: 'alive', at: [0, 0, 0] }, of: 4 },
    { t: 400, type: 'told', who: 2, text: 'You wake up.', of: 7 },
    { t: 400, type: 'told', who: 1, text: 'The mushroom was poisonous. You die.', of: 4 },
    { t: 460, type: 'act', who: 2, tool: 'leave', args: {} },
    { t: 460, type: 'exit', thing: two, of: 10 },
    { t: 460, type: 'enter', thing: { ...jackling(3), status: 'alive', at: [0, 0, 0] }, of: 10 },
    { t: 460, type: 'told', who: 3, text: 'You wake up.', of: 12 },
  ]);
  assert.deepEqual(jacklingsOf(lines), [{ id: 1, entered: 1, died: 5, left: 6 }, { id: 2, entered: 7, left: 11 }, { id: 3, entered: 12 }]);
  assert.deepEqual(scene.present().map(one => one.id), [3]);
});

test('phases are lines of the same record: the time is up, a person ends one, and the last ends the scene as the stage says it came out', () => {
  const { scene, lines, pass, phase, stop, ended } = played(island, { seed: 7, params: actors([[0, 0, 0]], { minutes: 10 }) });
  pass(600);
  assert.deepEqual([phase(), ended()], ['epilogue', null]);
  pass(5);
  stop();
  pass(6);
  scene.fromMind(1, 'think', 'They ask about the trees.');
  scene.fromMind(1, 'write', 'I wanted to know how many trees there are.');
  stop();
  assert.deepEqual(ended(), { why: 'It is over.', by: 'stage' });
  assert.deepEqual(checked([...lines]).slice(5), [
    { t: 600, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'The time was up after 10 min.' } },
    { t: 600, type: 'told', who: 1, text: TOLD.epilogue, of: 5 },
    { t: 605, type: 'change', thing: STAGE, now: { phase: 'interview', why: 'Ended by hand.' } },
    { t: 605, type: 'told', who: 1, text: TOLD.interview, of: 7 },
    { t: 611, type: 'think', who: 1, text: 'They ask about the trees.' },
    { t: 611, type: 'write', who: 1, text: 'I wanted to know how many trees there are.' },
    { t: 611, type: 'change', thing: STAGE, now: { ended: 'It is over.' } },
  ]);
});
