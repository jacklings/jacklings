// Whatever look a jackling has, it must be a jack the stage can show: on the ground, looking
// along +z, with clips that move joints it has.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { LOOK_PARTS, type JacklingLook as Look } from '@jacklings/scene';
import { MOVES } from '@jacklings/looks';
import { GAITS, SITTING, jack, leftOf } from '../src/stage/jack.ts';

const LOOKS: Look[] = LOOK_PARTS.hat.flatMap(hat => LOOK_PARTS.glasses.flatMap(glasses => LOOK_PARTS.head.flatMap(head => LOOK_PARTS.body.map(body => ({ hat, glasses, head, body, colour: '#e8553a' })))));

test('every mix is a jack that stands on the ground, upright, and looks along +z', () => {
  for (const look of LOOKS) {
    const { object, tall } = jack(look), box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3());
    assert.ok(Math.abs(box.min.y) < 0.01, `${JSON.stringify(look)}: its feet are at ${box.min.y}`);
    assert.equal(tall, box.max.y);
    assert.ok(tall > 1 && tall < 1.8 && tall > size.x && tall > size.z, `${JSON.stringify(look)}: ${tall} tall`);
    assert.ok(object.getObjectByName('EyeL')!.getWorldPosition(new THREE.Vector3()).z > 0);
  }
});

test('every mix moves by moving joints it has; a clip ends as it begins, and walking swings its legs', () => {
  for (const look of LOOKS) {
    const { object, hold, clips } = jack(look);
    assert.equal(object.getObjectByName('Hold'), hold);
    assert.deepEqual(Object.keys(clips).sort(), [...GAITS, ...MOVES, ...SITTING].sort());
    for (const clip of Object.values(clips)) for (const track of clip.tracks) {
      const [joint] = track.name.split('.');
      assert.ok(object.getObjectByName(joint!), `${JSON.stringify(look)}: ${clip.name}: ${track.name}`);
      const size = track.getValueSize(), values = [...track.values];
      for (let value = 0; value < size; value++) assert.ok(Math.abs(values[value]! - values.at(value - size)!) < 1e-6, `${clip.name}: ${track.name}`);
    }
    for (const [gait, limbs] of [['walking', ['LegL', 'LegR', 'ArmL', 'ArmR']], ['carrying', ['LegL', 'LegR']]] as const) for (const limb of limbs) {
      const swung = clips[gait].tracks.find(track => track.name === `${limb}.quaternion`)!.values;
      assert.ok(Math.abs(swung[24]! - swung[0]!) > 0.1, `${gait}: ${limb} does not swing`);
    }
  }
});

test('sitting on the ground, a jack comes down until its legs lie on it, out in front of it, while its arms go on as they do', () => {
  for (const look of LOOKS) {
    const { object, clips } = jack(look), mixer = new THREE.AnimationMixer(object), named = (name: string) => new THREE.Box3().setFromObject(object.getObjectByName(name)!);
    mixer.clipAction(clips.holding).play();
    mixer.clipAction(clips.sitting).play();
    mixer.update(0.5);
    object.updateMatrixWorld(true);
    const legs = named('LegL');
    assert.ok(legs.min.y > -0.03 && legs.min.y < 0.03, `${JSON.stringify(look)}: its legs are at ${legs.min.y}`);
    assert.ok(legs.max.z > 0.2, 'its legs are not in front of it');
    assert.ok(object.getObjectByName('ArmL')!.localToWorld(new THREE.Vector3(0, -0.3, 0)).z > 0.1, 'its hands are not in front of it');
  }
});

test('sitting on a seat, a jack’s legs hang down in front of it, deeper than out', () => {
  for (const look of LOOKS) {
    const { object, clips } = jack(look), mixer = new THREE.AnimationMixer(object);
    mixer.clipAction(clips.hanging).play();
    mixer.update(0.5);
    object.updateMatrixWorld(true);
    const { min, max } = new THREE.Box3().setFromObject(object.getObjectByName('LegL')!);
    assert.ok(min.y < -0.12, `${JSON.stringify(look)}: its legs reach down to ${min.y}`);
    assert.ok(-min.y > max.z - 0.35 && max.z > 0.2, 'they hang in front of it');
  }
});

test('with something in its hands, a jack holds its arms out; eating, what it holds comes to its mouth, and gets less', () => {
  for (const look of LOOKS) {
    const { object, hold, clips } = jack(look), mixer = new THREE.AnimationMixer(object);
    const hand = () => { object.updateMatrixWorld(true); return object.getObjectByName('ArmL')!.localToWorld(new THREE.Vector3(0, -0.3, 0)).z; };
    const down = hand();
    mixer.clipAction(clips.holding).play();
    mixer.update(0.5);
    assert.ok(hand() > down + 0.15, `${JSON.stringify(look)}: its hands are not in front of it`);
    mixer.stopAllAction();
    const before = hold.getWorldPosition(new THREE.Vector3());
    mixer.clipAction(clips.eat).play();
    mixer.update(clips.eat.duration * 0.3);
    const eye = object.getObjectByName('EyeL')!.getWorldPosition(new THREE.Vector3()), at = hold.getWorldPosition(new THREE.Vector3());
    assert.ok(at.y > before.y + 0.1 && at.y < eye.y && at.z > eye.z - 0.05, `${JSON.stringify(look)}: it holds it at ${at.toArray()}, its eye is at ${eye.toArray()}`);
  }
  assert.deepEqual([0, 0.1, 0.3, 0.5, 0.7, 0.9, 1].map(leftOf), [1, 1, 0.75, 0.5, 0.25, 0, 0]);
});

test('a jump lifts the whole jack, and a push takes it forward; both set it down where it was', () => {
  const { object, clips } = jack(LOOKS[0]!), mixer = new THREE.AnimationMixer(object);
  for (const [move, axis] of [['jump', 'y'], ['push', 'z']] as const) {
    const action = mixer.clipAction(clips[move]).play();
    mixer.update(clips[move].duration / 2);
    assert.ok(object.position[axis] > 0.3, move);
    action.stop();
    assert.equal(object.position[axis], 0);
  }
});
