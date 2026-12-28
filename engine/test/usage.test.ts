// What the minds used, kept beside the record; a mind that compacts; and how a scene's doings are shown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jackling, startOf } from '@jacklings/record';
import { COMPACT_AT, heldTime, Scene, stageShown, sum } from '../src/index.ts';
import pond, { frogs } from './pond/stage.ts';

const started = () => {
  const time = heldTime(), scene = new Scene(pond, { time, seed: 3, params: { ...frogs(2, { minutes: 0 }), saving: 'high' } });
  scene.start();
  time.pass(0);
  return scene;
};

test('what a mind used is no line of the record: it is summed by jackling beside it, and whoever keeps the scene hears each amount', () => {
  const scene = started(), heard: unknown[] = [];
  scene.listeners.push({ used: (who, usage) => heard.push([who, usage]) });
  scene.used(2, { input: 10, cached: 90, output: 5, cost: 0.01, paid: 'api' });
  scene.used(2, { input: 1, cached: 0, output: 1, cost: 0.01, paid: 'api' });
  scene.used(9, { input: 1, cached: 0, output: 1 });
  assert.deepEqual([scene.usage, scene.lines.length], [{ 2: { input: 11, cached: 90, output: 6, cost: 0.02 } }, 10]);
  assert.deepEqual(heard, [[2, { input: 10, cached: 90, output: 5, cost: 0.01, paid: 'api' }], [2, { input: 1, cached: 0, output: 1, cost: 0.01, paid: 'api' }]]);
});

test('usage adds up; a cost only where one was said', () => {
  assert.deepEqual(sum([{ input: 1, cached: 2, output: 3 }, { input: 1, cached: 0, output: 1 }]), { input: 2, cached: 2, output: 4 });
  assert.deepEqual(sum([{ input: 1, cached: 2, output: 3, cost: 0.5 }, { input: 1, cached: 0, output: 1, cost: 0.25 }]).cost, 0.75);
});

test('a scene says how much it saves, and a mind that summarised its conversation is no line of the record: its usage says after which line', () => {
  const scene = started(), heard: unknown[] = [], lines = scene.lines.length;
  scene.listeners.push({ compacted: (who, before) => heard.push([who, before]) });
  scene.compacted(1, 116_000);
  scene.compacted(1);
  assert.deepEqual([scene.lines.length, scene.usage[1]?.compacted], [lines, [lines - 1, lines - 1]]);
  assert.deepEqual(heard, [[1, 116_000], [1, undefined]]);
  assert.equal(startOf(scene.lines)?.saving, 'high');
  assert.ok(COMPACT_AT.high! < COMPACT_AT.medium! && COMPACT_AT.medium! < COMPACT_AT.low!);
  assert.equal(COMPACT_AT.none, undefined);
});

test('a scene\'s looks are its stage\'s', () => {
  const looks = pond.looks({});
  assert.deepEqual(looks.acts.look, { icon: 'eye' });
  assert.deepEqual([looks.shapes, looks.blocks], [pond.looks({}).shapes, pond.looks({}).blocks]);
});

test('a scene says of its stage what it is, and its settings as it declares them', () => {
  const stage = stageShown(pond);
  assert.deepEqual(stage.card, { title: 'Pond', about: pond.about, teaser: pond.teaser });
  assert.equal('points' in stage.card, false, 'its points are for people only');
  assert.deepEqual(Object.keys(stage.settings), Object.keys(pond.settings));
  assert.deepEqual(stage.roles, { frog: { title: 'Frog' } });
});
