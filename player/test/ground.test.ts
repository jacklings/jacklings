// How high the ground is around one who stands on a stage: where the circle of what it sees is laid.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { box, shape } from '@jacklings/looks';
import type { Position } from '@jacklings/record';
import { Blocks } from '../src/stage/blocks.ts';
import { SEA } from '../src/stage/space.ts';
import type { Standing } from '../src/staged.ts';

const block = (at: Position, look: object = { colour: '#777' }, shape?: string): Standing =>
  ({ thing: { what: 'block', at, kind: 'stone' }, key: String(at), at, turn: 0, tilt: 0, worn: { colour: '#777', ...shape && { shape } }, drawn: { bars: [] }, look, wears: JSON.stringify([look, shape]) }) as unknown as Standing;

const blocks = new Blocks();
blocks.draw([
  block([0, 0, -1]), block([0, 0, 0]), block([0, 0, 1]),
  block([1, 0, -1]),
  block([2, 0, -1]), block([2, 0, 0], undefined, 'bush'),
  block([3, 0, -1], { surface: 'water' }),
  block([4, 0, -1]), block([4, 0, 3]),
  block([5, 0, -1], undefined, 'field'),
], [], { field: shape([box([16, 16, 16]), box([1, 12, 1], [0, 14, 0])]) });

test('from a ledge, the ground is down below, and not at the height one stands', () => {
  assert.equal(blocks.groundAt(0, 0, 2), 2);
  assert.equal(blocks.groundAt(1, 0, 2), 0);
});

test('a hill in the way is ground on its top', () => assert.equal(blocks.groundAt(0, 0, 0), 2));
test('what has a shape is no ground', () => assert.equal(blocks.groundAt(2, 0, 0), 0));
test('a field is ground: its soil fills its block, whatever grows on it', () => assert.equal(blocks.groundAt(5, 0, 0), 0));
test('under a roof, the ground is the floor; on it, the roof', () => {
  assert.equal(blocks.groundAt(4, 0, 0), 0);
  assert.equal(blocks.groundAt(4, 0, 4), 4);
});
test('water is ground at its surface, and the sea where nothing is', () => {
  assert.equal(blocks.groundAt(3, 0, 2), SEA);
  assert.equal(blocks.groundAt(9, 9, 2), SEA);
});

test('a field of growth, each in the cell over its ground, is drawn as one mesh for each part of its shape', () => {
  const field = new Blocks(), stalks = shape([box([1, 12, 1], [-3, -2, 0]), box([1, 12, 1], [3, -2, 0])]);
  const at = Array.from({ length: 60 }, (_, i): Position => [i % 10, Math.floor(i / 10), 0]);
  field.draw(at.map(([x, y]) => block([x, y, -1])), at.map(one => ({ ...block(one, {}, 'stalks'), thing: { what: 'growth', id: String(one), at: one, kind: 'wheat' } })), { stalks });
  assert.deepEqual((field.object.children as { count?: number }[]).map(mesh => mesh.count), [60, 60, 60]);
  assert.deepEqual([field.groundAt(0, 0, 0), field.kindAt([0, 0, 0], 'growth'), field.kindAt([0, 0, 0], 'block')], [0, 'wheat', undefined]);
});
