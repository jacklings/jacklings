// The sides of a clock on the stage that show its time.

import './page.ts';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const { sidesOf } = await import('../src/stage/clocks.ts');

test('a flat clock shows its time in front and at the back, a square one on all four sides, each as far out as its box', () => {
  const quarters = (size: [number, number, number]) => sidesOf({ size }).map(({ turn, wide, out }) => [turn / (Math.PI / 2), wide, out]);
  assert.deepEqual(quarters([15, 8, 4]), [[0, 15, 2], [2, 15, 2]]);
  assert.deepEqual(quarters([16, 8, 16]), [[0, 16, 8], [1, 16, 8], [2, 16, 8], [3, 16, 8]]);
  assert.deepEqual(quarters([14, 8, 10]), [[0, 14, 5], [1, 10, 7], [2, 14, 5], [3, 10, 7]]);
});
