// What a shape does by itself, at a moment of the scene.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { holds, type Motion } from '@jacklings/looks';
import { BEE, SMOKE, beatOf, beeAt, posed, puffAt, type Kept } from '../src/stage/motions.ts';

const near = (value: number, wanted: number, by = 1e-6) => assert.ok(Math.abs(value - wanted) < by, `${value} is not ${wanted}`);

test('a wave goes back and forth once every so many seconds, each one of a kind on its own beat', () => {
  const motions: Motion[] = [{ joint: 'tail', does: 'turns', axis: 'y', by: 90, as: 'wave', every: 4 }];
  const turn = (seconds: number, beat = 0) => posed(motions, { seconds, beat, holds: () => false }, { held: [] }).joints.get('tail')!.turn[1];
  near(turn(0), 0);
  near(turn(1), Math.PI / 2);
  near(turn(3), -Math.PI / 2);
  near(turn(5), turn(1));
  near(turn(0, 0.25), Math.PI / 2);
  assert.notEqual(beatOf(1), beatOf(2));
  assert.equal(beatOf(7), beatOf(7));
});

test('a leap goes there and back and then rests until the next; a sweep goes from one side to the other', () => {
  const leap: Motion[] = [{ joint: 'body', does: 'shifts', axis: 'y', by: 16, as: 'leap', every: 10, lasts: 2 }];
  const high = (seconds: number) => posed(leap, { seconds, beat: 0, holds: () => false }, { held: [] }).joints.get('body')!.shift[1];
  near(high(0), 0);
  near(high(1), 1);
  near(high(2), 0);
  near(high(6), 0);
  near(high(11), 1);
  const sweep: Motion[] = [{ joint: 'body', does: 'turns', axis: 'z', by: 180, as: 'sweep', every: 10, lasts: 2 }];
  const turned = (seconds: number) => posed(sweep, { seconds, beat: 0, holds: () => false }, { held: [] }).joints.get('body')!.turn[2];
  near(turned(0), -Math.PI);
  near(turned(1), 0);
  near(turned(1.999), Math.PI, 0.01);
  near(turned(5), 0);
});

test('a joint grows by times its size at its most, and is its own size at rest', () => {
  const motions: Motion[] = [{ joint: 'chest', does: 'grows', axis: 'x', by: 2, as: 'leap', every: 4, lasts: 2 }];
  const size = (seconds: number) => posed(motions, { seconds, beat: 0, holds: () => false }, { held: [] }).joints.get('chest')!.size;
  assert.deepEqual(size(0), [1, 1, 1]);
  near(size(1)[0], 2);
  assert.deepEqual(size(3), [1, 1, 1]);
});

test('a held motion comes while its When holds and settles again; one on a joint moves while that joint is away', () => {
  const motions: Motion[] = [
    { joint: 'body', does: 'shifts', axis: 'y', by: 16, as: 'held', when: { is: 'flying' } },
    { joint: 'wingL', does: 'turns', axis: 'z', by: 60, as: 'wave', every: 0.3, when: { away: 'body' } },
  ];
  const kept: Kept = { held: [] };
  const at = (seconds: number, flying: boolean) => posed(motions, { seconds, beat: 0.1, holds: when => holds(when, { what: 'creature', ...flying && { flying: true } }) }, kept);
  const sits = at(0, false);
  assert.equal(sits.joints.get('body')!.shift[1], 0);
  assert.deepEqual(sits.joints.get('wingL')!.turn, [0, 0, 0]);
  assert.equal(sits.moving, false);
  let flies = at(0.1, true);
  assert.ok(flies.moving);
  const low = flies.joints.get('body')!.shift[1];
  assert.ok(low > 0 && low < 1, 'it does not jump up, it goes up');
  for (let seconds = 0.2; seconds < 4; seconds += 0.1) flies = at(seconds, true);
  near(flies.joints.get('body')!.shift[1], 1, 0.01);
  const flaps = [3.9, 3.93, 3.96, 4].map(seconds => at(seconds, true).joints.get('wingL')!.turn[2]);
  assert.ok(new Set(flaps.map(turn => turn.toFixed(3))).size > 1, 'its wings flap');
  let settles = at(4.1, false);
  for (let seconds = 4.2; seconds < 9; seconds += 0.1) settles = at(seconds, false);
  assert.equal(settles.joints.get('body')!.shift[1], 0);
  assert.deepEqual(settles.joints.get('wingL')!.turn, [0, 0, 0]);
  assert.equal(settles.moving, false);
});

test('smoke rises and is gone, one puff after the other; a bee circles; both the same at the same moment', () => {
  const puffs = [0, 1, 2].map(which => puffAt(which, 3, 1, 0.3));
  assert.deepEqual(puffs, [0, 1, 2].map(which => puffAt(which, 3, 1, 0.3)));
  assert.equal(new Set(puffs.map(puff => puff.at[1].toFixed(3))).size, 3);
  for (let seconds = 0; seconds < 5; seconds += 0.07) {
    const puff = puffAt(0, 3, seconds, 0.3), bee = beeAt(1, seconds, 0.3);
    assert.ok(puff.at[1] >= 0 && puff.at[1] <= SMOKE.rises && puff.size > 0);
    near(Math.hypot(bee.at[0], bee.at[2]), BEE.circles);
  }
  near(puffAt(0, 3, 0.37, 0).at[1], puffAt(0, 3, 0.37 + SMOKE.every, 0).at[1]);
  assert.notDeepEqual(beeAt(0, 2, 0.3).at, beeAt(1, 2, 0.3).at);
});
