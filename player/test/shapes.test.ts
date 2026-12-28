// A shape as a thing that moves: its parts on its joints, painted from its kind's colour, and what it gives.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { box, shape } from '@jacklings/looks';
import { SIDES, type Side, type ThingState } from '@jacklings/record';
import { holdsOn } from '../src/staged.ts';
import { orient, turnedSide } from '../src/stage/space.ts';
import { movingJoints } from '../src/stage/motions.ts';
import { PLAIN_CREATURE, PLAIN_ITEM, Rig, held, lying } from '../src/stage/rig.ts';

const meshes = (thing: THREE.Object3D) => { let count = 0; thing.traverse(part => { if (part instanceof THREE.Mesh) count++; }); return count; };

const bird = shape([box([4, 4, 6], [0, 0, 0], { joint: 'body' }), box([4, 1, 3], [0, 0, 0], { joint: 'wingL' }), box([4, 1, 3], [0, 0, 0], { joint: 'wingR' })], {
  joints: { body: { at: [0, 2, 0] }, wingL: { at: [2, 5, 0], on: 'body' }, wingR: { at: [-2, 5, 0], on: 'body' } },
  motions: [{ joint: 'body', does: 'shifts', axis: 'y', by: 16, as: 'held', when: { is: 'flying' } }],
});

test('parts on a joint that moves are a thing that moves, each joint on the one it hangs on', () => {
  assert.deepEqual([...movingJoints(bird)].sort(), ['body', 'wingL', 'wingR']);
  assert.equal(movingJoints(shape([box([2, 2, 2])])).size, 0);
  const rig = new Rig(bird, { colour: '#3366cc' });
  assert.equal(meshes(rig.object), bird.parts.length);
  assert.ok(rig.alive && !rig.empty);
  const wing = rig.object.getObjectByName('wingL')!;
  assert.equal(wing.parent?.name, 'body');
  assert.deepEqual(wing.position.toArray(), [2 / 16, 5 / 16, 0]);
});

test('a shape is painted from its kind\'s colour: darker, lighter, or in a colour of its own; what glows is lit', () => {
  const made = new Rig(shape([box([4, 4, 4]), box([4, 4, 4], [0, 0, 0], { light: -0.5 }), box([4, 4, 4], [0, 0, 0], { light: 1 }), box([4, 4, 4], [0, 0, 0], { colour: '#ff0000' }), box([4, 4, 4], [0, 0, 0], { glows: true })]), { colour: '#804020' });
  const colours = made.object.children.filter((part): part is THREE.Mesh => part instanceof THREE.Mesh).map(part => (part.material as THREE.MeshLambertMaterial).color.getHexString());
  assert.deepEqual(colours.slice(0, 4), ['804020', new THREE.Color('#804020').multiplyScalar(0.5).getHexString(), 'ffffff', 'ff0000']);
  const lit = made.object.children[4] as THREE.Mesh;
  assert.ok(lit.material instanceof THREE.MeshBasicMaterial || (lit.material as THREE.MeshLambertMaterial).emissive.getHex() > 0);
});

test('a part is shown while its When holds; an item lies on the ground; a kind without a shape is a plain box', () => {
  const flowers = shape([box([2, 6, 2]), box([3, 3, 3], [0, 6, 0], { when: { is: 'blooming' } })], { gives: [{ gives: 'swarm', from: [0, 8, 0], many: 2, when: { is: 'blooming' } }] });
  let blooming = false;
  const rig = new Rig(flowers, { holds: () => blooming }), shown = () => { let count = 0; rig.object.traverse(part => { if (part instanceof THREE.Mesh && part.visible && part.parent?.visible !== false) count++; }); return count; };
  assert.equal(shown(), 1);
  blooming = true;
  rig.live(1);
  assert.equal(shown(), 2 + 2 * 2);
  const { object: lies } = lying(shape([box([12, 1, 12])]), { colour: '#ffffff' }), bounds = new THREE.Box3().setFromObject(lies);
  assert.ok(Math.abs(bounds.min.y) < 1e-6);
  assert.equal(meshes(held(undefined, '#ff0000')), PLAIN_ITEM.parts.length);
  assert.equal(meshes(lying(undefined).object), 1);
  assert.equal(meshes(new Rig(PLAIN_CREATURE).object), 1);
});

test('a part shown beside a neighbour is drawn on the side where that neighbour is, however the block is turned', () => {
  for (const turn of [0, 90, 180, 270]) {
    for (const side of Object.keys(SIDES) as Side[]) {
      const [dx, dy] = SIDES[side], placed = new THREE.Object3D();
      orient(placed, turn);
      placed.updateMatrixWorld();
      const part = new THREE.Vector3(dx, 0, -dy).applyMatrix4(placed.matrixWorld), drawn = [Math.round(part.x) || 0, Math.round(-part.z) || 0];
      assert.deepEqual(turnedSide([dx, dy], turn), drawn, `${side} at turn ${turn}`);
      const fence: ThingState = { what: 'block', kind: 'fence', at: [0, 0, 0], turn };
      assert.ok(holdsOn({ beside: side }, fence, at => (String(at) === `${drawn[0]},${drawn[1]},0` ? 'fence' : undefined)), `${side} at turn ${turn}`);
    }
  }
});
