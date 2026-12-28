// The example .jacky is a real scene, recorded on orchard: it unpacks and plays to its end, with all it shows.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FORMAT, unpack, marksOf, named, wordsOf } from '@jacklings/scene';
import { isIcon } from '@jacklings/looks';
import { marksIn, marksOn, modelsOf } from '../src/layers.ts';
import { Playback } from '../src/playback.ts';
import { staging } from '../src/staged.ts';

test('the example scene unpacks and plays to its end', async () => {
  const bundle = await unpack(new Blob([readFileSync(join(import.meta.dirname, '..', 'examples', 'orchard.jacky'))]));
  assert.equal(bundle.format, FORMAT);
  assert.equal(bundle.about.stage?.id, 'jacklings/orchard');
  assert.equal(bundle.record[0]?.type, 'start');
  assert.ok(bundle.record.length > 100);
  assert.deepEqual(bundle.jacklings.map(member => member.name), ['Ageru', 'Enapu', 'Funelv']);
  assert.equal(named(bundle.about, bundle.layers), 'A Good First Day');
  assert.ok(wordsOf(bundle.layers).summary);
  assert.ok(modelsOf(bundle.layers).length);
  assert.ok(marksOf(bundle.layers).every(mark => mark.jackling === undefined || [1, 2, 3].includes(mark.jackling)));
  assert.ok(marksOn(marksIn(bundle.layers), 1).length > 0);
  assert.ok(Object.values(bundle.looks.acts).every(act => act.icon === undefined || isIcon(act.icon)));
  const playback = new Playback();
  playback.jacklings = bundle.jacklings;
  playback.add(bundle.record);
  const end = playback.at(playback.length), staged = staging(bundle.looks, bundle.jacklings.map(member => member.number))(end.things, end.going);
  assert.ok(staged.blocks.length > 100);
  assert.deepEqual(staged.jacklings.filter(one => !one.dead).map(one => one.id), [1, 2, 3]);
  for (const { worn } of [...staged.blocks, ...staged.items]) assert.ok(worn.shape === undefined || bundle.looks.shapes[worn.shape], `the shape ${worn.shape} comes with the scene`);
});
