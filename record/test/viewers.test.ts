// Viewers see what is not secret, and all of it from the first phase that reveals on.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { STAGE, thingsAfter, viewedAfter, viewing, type Line } from '../src/index.ts';
import { PHASES, TIED_VOTE } from './cases.ts';

const ballots = (things: ReadonlyMap<string, unknown>) => [...things.keys()].filter(key => key.startsWith('ballot '));

test('while a vote runs, viewers see the vote but no ballot, and none of the lines that cast one', () => {
  const viewers = viewedAfter(TIED_VOTE, 22);
  assert.equal(viewers.revealed, false);
  assert.deepEqual(ballots(viewers.things), []);
  assert.equal(viewers.things.has('vote v1'), true);
  assert.deepEqual(TIED_VOTE.slice(9, 15).map(line => viewers.sees(line)), [true, true, false, false, false, false]);
  assert.equal(ballots(thingsAfter(TIED_VOTE, 22)).length, 4);
});

test('the counts are no secret when the vote closes, the ballots still are', () => {
  const viewers = viewedAfter(TIED_VOTE, 34);
  assert.deepEqual(viewers.things.get('vote v2'), thingsAfter(TIED_VOTE, 34).get('vote v2'));
  assert.deepEqual(ballots(viewers.things), []);
});

test('once a phase that reveals begins viewers see everything, also what was secret before', () => {
  const viewers = viewedAfter(TIED_VOTE);
  assert.equal(viewers.revealed, true);
  assert.deepEqual(viewers.things, thingsAfter(TIED_VOTE));
  assert.equal(ballots(viewers.things).length, 6);
  assert.equal(viewers.things.has('jackling 3'), false);
  assert.ok(TIED_VOTE.every(line => viewers.sees(line)));
});

test('line after line: a secret thing that changes openly stays unseen, and once a phase that reveals begins every secret is seen', () => {
  const viewers = viewing();
  const lines: Line[] = [
    { type: 'start', t: 0, stage: 'island', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: PHASES, seed: 1, began: 0, blocks: [], things: [] },
    { t: 1, type: 'enter', thing: { what: 'trap', id: 'a', at: [1, 1, 0] }, secret: true },
    { t: 2, type: 'change', thing: { what: 'trap', id: 'a' }, now: { set: true } },
    { t: 3, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'Stopped.' } },
    { t: 5, type: 'enter', thing: { what: 'trap', id: 'b', at: [2, 2, 0] }, secret: true },
  ];
  const seen = lines.map(line => { viewers.take(line); return [...viewers.things.keys()]; });
  assert.deepEqual(seen, [['stage stage'], ['stage stage'], ['stage stage'], ['stage stage', 'trap a'], ['stage stage', 'trap a', 'trap b']]);
  assert.deepEqual([viewers.revealed, viewers.sees(lines[4]!), viewers.sees(lines[2]!)], [true, true, true]);
});

test('a phase that does not reveal keeps the secrets', () => {
  const viewers = viewing();
  for (const line of [TIED_VOTE[0]!, { t: 1, type: 'change' as const, thing: STAGE, now: { phase: 'play' } }]) viewers.take(line);
  assert.equal(viewers.revealed, false);
});
