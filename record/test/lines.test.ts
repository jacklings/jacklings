// A jackling is a chat, and why anything happened is the line it is of.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { STAGE, answerOf, askedOf, causesOf, chatOf, heardOf, lengthOf, lineAt, linesOf, stretchesOf, toldOf, type Line } from '../src/index.ts';
import { HEARD_BY_TWO, INTERVIEW_AFTER_THE_END, LIVES_AT_ONE_SEAT, RAIN, TIED_VOTE, THROW_CAUGHT, VOLCANO_ON_A_TIMER } from './cases.ts';

test('a jackling\'s chat is all it was told, thought, wrote and did, in order, and nothing of anyone else', () => {
  assert.deepEqual(chatOf(HEARD_BY_TWO, 1).map(({ number, line }) => [number, line.type]), [[2, 'told'], [9, 'think'], [10, 'act'], [13, 'told'], [14, 'write']]);
  assert.deepEqual(chatOf(HEARD_BY_TWO, 4).map(({ number }) => number), [8]);
  assert.deepEqual(chatOf(HEARD_BY_TWO, 9), []);
});

test('a sentence is heard by the two who are near, and the one who said it gets its answer', () => {
  assert.deepEqual(toldOf(HEARD_BY_TWO, 10).map(({ line }) => line.who), [2, 3, 1]);
  assert.deepEqual(answerOf(HEARD_BY_TWO, 10), { number: 13, line: HEARD_BY_TWO[13] });
  assert.equal(answerOf(HEARD_BY_TWO, 9), undefined);
  const ownCatch = [...HEARD_BY_TWO.slice(0, 11), { t: 5, type: 'told' as const, who: 1, text: 'You hear your echo.', of: 10 }, { t: 5, type: 'told' as const, who: 1, text: 'You said it.', of: 10 }];
  assert.equal(answerOf(ownCatch, 10)?.line.text, 'You said it.');
});

test('a throw causes the block\'s flight and what the thrower and the catcher are told', () => {
  assert.deepEqual(linesOf(THROW_CAUGHT, 5).map(({ number, line }) => [number, line.type]), [[6, 'change'], [7, 'told'], [8, 'told']]);
  assert.equal(answerOf(THROW_CAUGHT, 5)?.line.text, 'You threw the grey block. Someone else at (2, 0) caught it.');
  assert.deepEqual(toldOf(THROW_CAUGHT, 5).map(({ line }) => line.who), [3, 1]);
});

test('the fire of the second tree goes back to the first tree, the meteor, and the eruption no line caused', () => {
  assert.deepEqual(causesOf(VOLCANO_ON_A_TIMER, 10), [8, 6, 5, 3]);
  assert.deepEqual(causesOf(VOLCANO_ON_A_TIMER, 3), []);
  assert.deepEqual(causesOf(VOLCANO_ON_A_TIMER, 9), [8, 6, 5, 3]);
});

test('the second vote and who is out go back to the tie, the first vote and the bell', () => {
  assert.deepEqual(causesOf(TIED_VOTE, 33), [32, 25, 23, 10, 9]);
  assert.deepEqual(linesOf(TIED_VOTE, 23).map(({ line }) => line.type), ['effect', 'enter']);
});

test('rain is told to everyone it falls on', () => {
  assert.deepEqual(toldOf(RAIN, 5).map(({ line }) => [line.who, line.text]), [[1, 'It starts to rain.'], [2, 'It starts to rain.']]);
});

test('an interview is the same chat: what an answer answers is the last a host said to its jackling before it, not what others answered in between, nor how the phase opened', () => {
  assert.deepEqual(chatOf(INTERVIEW_AFTER_THE_END, 2).map(({ number }) => number), [4, 8, 11, 15, 18, 20, 23, 25, 27, 30, 33]);
  const asked = (act: number) => askedOf(INTERVIEW_AFTER_THE_END, act)?.line.text;
  assert.equal(asked(9), undefined, 'asked nothing yet: nothing');
  assert.deepEqual([16, 20].map(asked), ['Interviewer: "What did you want?"', 'Interviewer: "What did you want?"']);
  assert.deepEqual([27, 31].map(asked), ['Interviewer: "Who helped you?"', 'Interviewer: "Who helped you?"']);
  assert.equal(askedOf(INTERVIEW_AFTER_THE_END, 14), undefined, 'a told line answers nothing');
});

test('a scene is as long as its last line is late, and a moment is at the last line that has happened by then', () => {
  assert.equal(lengthOf(LIVES_AT_ONE_SEAT), 500);
  assert.equal(lengthOf([]), 0);
  assert.deepEqual([-1, 0, 1, 39, 40, 400, 9999].map(seconds => lineAt(LIVES_AT_ONE_SEAT, seconds)), [-1, 0, 2, 2, 4, 9, 13]);
});

test('who heard a say is whom it reached, without the one who said it', () => {
  assert.deepEqual(heardOf(HEARD_BY_TWO, 10).map(({ number, line }) => [number, line.who]), [[11, 2], [12, 3]]);
  assert.deepEqual(heardOf(HEARD_BY_TWO, 9), [], 'a thought is no act');
});

test('a record is a row of phases: each from the line that began it to the next; a reader picks lines by the kinds of their phases', () => {
  const phase = (t: number, kind: string, why?: string): Line => ({ t, type: 'change', thing: STAGE, now: { phase: kind, ...why && { why } } });
  const lines = [...INTERVIEW_AFTER_THE_END.slice(0, 1), phase(0, 'play'), ...INTERVIEW_AFTER_THE_END.slice(1, 4), phase(600, 'interview', 'The time is up.'), { t: 605, type: 'told' as const, who: 1, text: 'Why?', of: 5 }];
  assert.deepEqual(stretchesOf(lines), [{ kind: 'play', most: 600, from: 1, to: 5 }, { kind: 'interview', most: 300, from: 5, to: 7 }]);
  assert.deepEqual(stretchesOf(HEARD_BY_TWO), [], 'no phase began');
});

