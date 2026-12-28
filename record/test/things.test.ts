// The things on a stage are what the lines up to a moment made of them.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { STAGE, checked, heldBy, jackling, keyOf, placeKey, take, thingOf, thingsAfter, thingsOf, type Line, type Things } from '../src/index.ts';
import { LIVES_AT_ONE_SEAT, TIED_VOTE, THROW_CAUGHT, TIDE_AND_DAYLIGHT, VOLCANO_ON_A_TIMER } from './cases.ts';

const BLOCK = { what: 'block', id: 'b7' };

test('a thrown block that is caught is in the catcher\'s hand, and where it is put down it is in no hand, known by its position again', () => {
  assert.deepEqual(heldBy(thingsAfter(THROW_CAUGHT, 5), 1), [{ ...BLOCK, kind: 'grey', heldBy: 1 }]);
  const caught = thingsAfter(THROW_CAUGHT, 6);
  assert.deepEqual([heldBy(caught, 1), heldBy(caught, 3)], [[], [{ ...BLOCK, kind: 'grey', heldBy: 3 }]]);
  const down = thingsAfter(THROW_CAUGHT);
  assert.equal(thingOf(down, BLOCK), undefined);
  assert.deepEqual(thingOf(down, { what: 'block', at: [3, 0, 0] }), { what: 'block', kind: 'grey', at: [3, 0, 0] });
});

test('taking line after line gives what the whole record gives, and a thing that changed is a new one', () => {
  const things: Things = new Map(), seen: unknown[] = [];
  THROW_CAUGHT.forEach((line, number) => {
    take(things, line);
    assert.deepEqual(things, thingsAfter(THROW_CAUGHT, number));
    seen.push(thingOf(things, BLOCK));
  });
  assert.equal(seen[5], seen[4]);
  assert.notEqual(seen[6], seen[5]);
  assert.equal(thingsAfter(THROW_CAUGHT, -1).size, 0);
});

test('the stage is a thing from the start, with the tide and the light it began with and those it has now', () => {
  assert.deepEqual(thingOf(thingsAfter(THROW_CAUGHT, 0), STAGE), STAGE);
  assert.deepEqual(thingOf(thingsAfter(TIDE_AND_DAYLIGHT, 2), STAGE), { ...STAGE, tide: 0, light: 1 });
  assert.deepEqual(thingOf(thingsAfter(TIDE_AND_DAYLIGHT, 5), STAGE), { ...STAGE, tide: 2, light: 0.2 });
  assert.equal(thingsAfter(TIDE_AND_DAYLIGHT, 5).has('timer dusk'), false);
});

test('the stage thing says which phase began, and why the one before ended', () => {
  assert.equal(thingOf(thingsAfter(TIED_VOTE, 34), STAGE)?.phase, undefined);
  assert.deepEqual(thingOf(thingsAfter(TIED_VOTE), STAGE), { ...STAGE, phase: 'epilogue', why: 'The imposter is out.' });
});

test('a meteor enters, flies and is gone; the trees it and the fire reached burn, and the volcano stops erupting', () => {
  assert.deepEqual(thingOf(thingsAfter(VOLCANO_ON_A_TIMER, 6), { what: 'meteor', id: 'm1' }), { what: 'meteor', id: 'm1', at: [6, 0, 2] });
  const after = thingsAfter(VOLCANO_ON_A_TIMER);
  assert.equal(thingOf(after, { what: 'meteor', id: 'm1' }), undefined);
  assert.deepEqual([...after.values()].filter(thing => thing.burning).map(thing => thing.id), ['t1', 't2']);
  assert.deepEqual(thingOf(after, { what: 'volcano', id: 'volcano' }), { what: 'volcano', id: 'volcano', at: [0, 0, 0], erupts: 300, erupting: false });
});

test('a dead jackling stays on the stage, one that left does not', () => {
  const after = thingsAfter(LIVES_AT_ONE_SEAT);
  assert.deepEqual(thingOf(after, jackling(1)), { ...jackling(1), status: 'dead', at: [0, 0, 0] });
  assert.equal(thingOf(after, jackling(2)), undefined);
});

test('the things of one kind are found by the stage\'s word for them', () => {
  assert.deepEqual(thingsOf(thingsAfter(TIED_VOTE, 22), 'ballot').map(ballot => [ballot.by, ballot.for]), [[1, 2], [2, 3], [3, 2], [4, 3]]);
  assert.deepEqual(thingsOf(thingsAfter(TIED_VOTE), 'meteor'), []);
});

test('a jackling\'s own name and the names it gave are its own: by a thing\'s key, or by a place', () => {
  const named: Line[] = [...THROW_CAUGHT,
    { t: 10, type: 'change', thing: jackling(1), now: { name: 'Moss' } },
    { t: 11, type: 'change', thing: jackling(1), now: { names: { [keyOf(jackling(3))]: 'Friend', [placeKey([3, 0, 0])]: 'the corner' } } }];
  assert.deepEqual(thingOf(thingsAfter(checked(named)), jackling(1)), { ...jackling(1), status: 'alive', at: [0, 0, 0], name: 'Moss', names: { 'jackling 3': 'Friend', 'at 3 0 0': 'the corner' } });
  for (const now of [{ name: 7 }, { names: ['Friend'] }, { names: { 'jackling 3': 7 } }])
    assert.throws(() => checked([...THROW_CAUGHT, { t: 10, type: 'change', thing: jackling(1), now }]), /Line 12 \(change\): the "(name|names)" of jackling 1 is not right\./);
});
