// The script: every line as parts, and written out plainly.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { STAGE, scriptOf, written } from '../src/index.ts';
import { CASES, LIVES_AT_ONE_SEAT, TIED_VOTE, THROW_CAUGHT, VOLCANO_ON_A_TIMER } from './cases.ts';

test('every line has its part, at its own number', () => {
  for (const [name, lines] of Object.entries(CASES)) assert.deepEqual(scriptOf(lines).map(part => part.number), lines.map((_, number) => number), name);
});

test('a part says who, what happened and the text, each by itself', () => {
  const script = scriptOf(THROW_CAUGHT);
  assert.deepEqual(script[0], { number: 0, t: 0, thing: STAGE, did: 'starts', text: 'island' });
  assert.deepEqual(script[5], { number: 5, t: 6.859, who: 1, did: 'does', word: 'throw', text: '{"direction":90,"angle":45,"power":1}' });
  assert.deepEqual(script[6], { number: 6, t: 6.861, thing: { what: 'block', id: 'b7' }, did: 'changes', text: '{"heldBy":3}', of: 5 });
  assert.deepEqual(script[7], { number: 7, t: 6.861, who: 3, did: 'is told', text: 'You caught a grey block that someone threw.', of: 5 });
});

test('a jackling enters, dies and exits; a phase begins, the scene ends; an effect shows by its name', () => {
  assert.deepEqual(scriptOf(LIVES_AT_ONE_SEAT).filter(part => !['is told', 'does', 'writes', 'thinks'].includes(part.did)).map(part => [part.who, part.did, part.text]), [
    [undefined, 'starts', 'island'], [1, 'enters', '{"status":"alive","at":[0,0,0]}'],
    [1, 'dies', ''], [2, 'enters', '{"status":"alive","at":[0,0,0]}'], [2, 'exits', ''],
  ]);
  const vote = scriptOf(TIED_VOTE);
  assert.deepEqual(vote[35], { number: 35, t: 712, thing: STAGE, did: 'begins', word: 'epilogue', text: 'The imposter is out.', of: 32 });
  assert.deepEqual(scriptOf([{ t: 750, type: 'change', thing: STAGE, now: { ended: 'The epilogue is over.' } }])[0], { number: 0, t: 750, thing: STAGE, did: 'ends', text: 'The epilogue is over.' });
  assert.deepEqual(vote[34], { number: 34, t: 710, did: 'shows', word: 'announcement', text: 'Jackling 3 is out.', of: 32 });
  assert.deepEqual(vote[12], { number: 12, t: 600, thing: { what: 'ballot', id: 'v1-1' }, did: 'enters', text: '{"vote":"v1","by":1,"for":2}', of: 11, secret: true });
  assert.deepEqual(scriptOf(VOLCANO_ON_A_TIMER)[4], { number: 4, t: 120, thing: { what: 'volcano', id: 'volcano' }, did: 'shows', word: 'eruption', text: '', of: 3 });
});

test('written out, a part is one line with its number first; a jackling is called as the reader likes', () => {
  const script = scriptOf(TIED_VOTE).map(part => written(part));
  assert.equal(script[9], '[9] 590s Jackling 1 does ring');
  assert.equal(script[11], '[11] 600s Jackling 1 does vote (secret): {"for":2}');
  assert.equal(script[13], '[13] 600s Jackling 1 is told (of 11) (secret): Your vote is in.');
  assert.equal(script[23], '[23] 650s vote v1 changes (of 10): {"open":false,"counts":{"2":2,"3":2},"tied":[2,3]}');
  assert.equal(script[33], '[33] 710s Jackling 3 exits (of 32)');
  assert.equal(script[34], '[34] 710s shows announcement (of 32): Jackling 3 is out.');
  assert.equal(script[35], '[35] 712s The stage begins epilogue (of 32): The imposter is out.');
  assert.equal(written(scriptOf(TIED_VOTE)[33]!, who => ['', 'Ada', 'Bo', 'Madert'][who]!), '[33] 710s Madert exits (of 32)');
});
