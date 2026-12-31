// How high the ground is around one who stands on a stage: where the circle of what it sees is laid.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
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

test('growth gives way to what lies in it: pressed flat there, leaning away beside it, upright further off, in the same meshes', () => {
  const field = new Blocks(), high = 12, stalks = shape([box([1, high, 1], [0, high / 2 - 8, 0]), box([1, 1, 1], [0, 0, 0], { joint: 'top' })], { joints: { top: { at: [0, 4, 0] } }, motions: [{ joint: 'top', does: 'turns', axis: 'x', by: 5, as: 'wave', every: 2 }] });
  const nests: Position[] = [[0, 0, 0]], growth = [0, 1, 2].map((x): Standing => ({ ...block([x, 0, 0], {}, 'stalks'), ...x < 2 && { nests } }));
  field.draw([], growth, { stalks });
  const [stalk, top] = field.object.children as THREE.InstancedMesh[], up = (at: number) => { const matrix = new THREE.Matrix4(); stalk!.getMatrixAt(at, matrix); return new THREE.Vector3(0, 1, 0).transformDirection(matrix); };
  assert.deepEqual([stalk!.count, top!.count], [3, 2], 'what moves by itself lies still where it gives way');
  assert.ok(up(0).y < 0.2 && up(1).y < 0.95 && up(1).x > 0.3, 'away from what lies there');
  assert.ok(up(2).y > 0.999);
});

test('growth without a shape is pressed to its floor by what lies in it, and stands beside it', () => {
  const field = new Blocks(), nests: Position[] = [[0, 0, 3]];
  field.draw([], [0, 1].map((x): Standing => ({ ...block([x, 0, 3]), nests })), {});
  const box = (at: number) => { const matrix = new THREE.Matrix4(); (field.object.children[0] as THREE.InstancedMesh).getMatrixAt(at, matrix); return new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5)).applyMatrix4(matrix); };
  assert.deepEqual([box(0).min.y, box(1).min.y, box(1).max.y], [3, 3, 4]);
  assert.ok(box(0).max.y < 3.1);
});
