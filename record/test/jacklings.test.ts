// Who was on the stage, and what became of each.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { STAGE, jackling, jacklingsOf, phaseLeft, phaseOf, restsAt, type Line, type Ref } from '../src/index.ts';
import { LIVES_AT_ONE_SEAT, TIED_VOTE } from './cases.ts';

test('a jackling wakes, rests, wakes again and dies; a new one enters, and leaves', () => {
  assert.deepEqual(jacklingsOf(LIVES_AT_ONE_SEAT), [{ id: 1, entered: 1, died: 8 }, { id: 2, entered: 10, left: 13 }]);
  assert.deepEqual(jacklingsOf(LIVES_AT_ONE_SEAT.slice(0, 8)), [{ id: 1, entered: 1 }]);
});

test('a mind rests from what it wrote until it is told something or acts again', () => {
  assert.deepEqual([3, 4, 5, 6, 7].map(number => restsAt(LIVES_AT_ONE_SEAT, number, 1)), [false, true, false, false, false]);
  assert.equal(restsAt(LIVES_AT_ONE_SEAT, 4, 2), false);
});

test('one voted out has left, until it enters again', () => {
  assert.deepEqual(jacklingsOf(TIED_VOTE)[2], { id: 3, entered: 5, left: 33 });
  const back = [...TIED_VOTE, { t: 800, type: 'enter' as const, thing: { ...jackling(3), status: 'alive' } }];
  assert.deepEqual(jacklingsOf(back).map(({ id, left }) => [id, left]), [[1, undefined], [2, undefined], [3, undefined], [4, undefined]]);
});

test('what a line says of a phase is read in one place', () => {
  const change = (thing: Ref, now: Record<string, unknown>) => ({ t: 1, type: 'change' as const, thing, now });
  assert.deepEqual([{ phase: 'epilogue', why: 'The time is up.' }, { tide: 2 }].map(now => phaseOf(change(STAGE, now))), ['epilogue', undefined]);
  assert.equal(phaseOf(change(jackling(1), { phase: 'epilogue' })), undefined);
});

test('a phase has its most before it begins, fewer seconds while it runs, and what it had while it waits and after it ended', () => {
  const lines: Line[] = [
    { type: 'start', t: 0, stage: 'square', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 100, phases: [{ kind: 'meeting', most: 30 }] }, { kind: 'epilogue', most: 60 }], seed: 1, began: 0, blocks: [], things: [] },
    { t: 5, type: 'change', thing: STAGE, now: { phase: 'play' } },
    { t: 25, type: 'change', thing: STAGE, now: { phase: 'meeting', why: 'The bell rang.' } },
    { t: 40, type: 'change', thing: STAGE, now: { phase: 'play', left: 80, why: 'Out.' } },
    { t: 70, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'Built.' } },
  ];
  assert.deepEqual([0, 15, 30, 50, 90].map(second => phaseLeft(lines, 'play', second)), [100, 90, 80, 70, 50]);
  assert.equal(phaseLeft(lines, 'vote', 10), undefined);
});
