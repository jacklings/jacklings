// What a body can do: changed while a scene runs, a creature's own, one with no sight, and what is no ability.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { ABILITIES, BLOCK, CREATURE, defineStage, trait, type Able, type Body, type Jackling, type Settable } from '../src/index.ts';

const leap = trait.verb('leap', 'Leap.', () => ({ args: { far: { type: 'number', min: 1, max: 'jumps', about: 'steps' } }, does: (_stage, _me, { far }) => ({ told: `${far}` }) }));
let rabbit: Body;
const field = (abilities: Able, does: (me: Jackling) => Settable = () => ({}), sighted = true) => {
  const shows = trait.sight('shows', 'Sight.', () => ({ located: false, view: () => 'You see.', news: () => undefined }));
  return played(defineStage({
    title: 'Field', about: 'A test.', teaser: 'Who can?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {}, abilities,
    phases: () => [{ kind: 'play', verbs: [leap(), trait.verb('tire', 'Tire.', () => ({ does: (_stage, me) => (me.set(does(me)), { told: `${me.jumps} ${me.sees}` }) }))()] }],
    things: [
      trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }))(),
      trait.thing('rabbit', 'A rabbit.', () => ({ what: CREATURE, abilities: { climbs: 1 } }))(),
    ],
    ...sighted && { sight: shows() },
    on: {
      appears(stage) {
        for (const cell of stage.square(5)) stage.place('floor', [...cell, 1]);
        rabbit = stage.place('rabbit', [1, 1]) as Body;
        stage.jacklings[0]!.enter([0, 0]);
      },
    },
  }));
};

test('what a jackling can do is changed as a fact, for the record too, and null makes it as it was; higher up it sees further all along', async () => {
  let next: Settable = { jumps: 7, sees: 5 };
  const { act, things } = field({ jumps: 4 }, () => next), jumps = () => [...things().values()].find(thing => thing.what === 'jackling')!;
  assert.deepEqual([jumps().jumps, jumps().sees], [4, ABILITIES.sees + 2]);
  assert.equal(await act(1, 'tire'), '7 7');
  assert.deepEqual([jumps().jumps, jumps().sees], [7, 7]);
  next = { jumps: null, sees: null };
  assert.equal(await act(1, 'tire'), '4 5');
  assert.deepEqual([jumps().jumps, jumps().sees], [4, 5]);
});

test('an argument is limited by the ability it names, as it is now; who has no number to give does not get the tool', async () => {
  let next: Settable = { jumps: 1 };
  const { act, tools } = field({ jumps: 4 }, () => next);
  assert.deepEqual(tools(1).leap!.args.far, { type: 'number', min: 1, max: 4, about: 'steps' });
  assert.equal(await act(1, 'leap', { far: 4 }), '4');
  await act(1, 'tire');
  assert.equal(await act(1, 'leap', { far: 2 }), 'Far must be a number from 1 to 1.');
  next = { jumps: 0 };
  await act(1, 'tire');
  assert.deepEqual(Object.keys(tools(1)), ['tire']);
});

test('a creature can do what its thing says, and the record is not told of it', () => {
  const { things } = field({ climbs: 3 });
  assert.deepEqual([rabbit.climbs, rabbit.jumps], [1, ABILITIES.jumps]);
  assert.ok([...things().values()].every(thing => thing.what !== CREATURE || !('climbs' in thing)));
});

test('without a sight a jackling sees nothing', () => {
  const { things } = field({ sees: 9 }, undefined, false);
  assert.equal([...things().values()].find(thing => thing.what === 'jackling')!.sees, 0);
});

test('what is no ability, or no number for one, is said as the stage is made', () => {
  assert.throws(() => field({ flies: 3 } as Able), /There is no ability "flies": there are sees, hears, reaches, jumps, climbs, throws\./);
  assert.throws(() => field({ jumps: -1 }), /The ability "jumps" is -1: it is a whole number, 0 or more\./);
});
