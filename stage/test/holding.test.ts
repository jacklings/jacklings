// What a jackling holds as it goes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { BLOCK, defineStage, trait } from '../src/index.ts';

test('a jackling that leaves holding a block lets it go where it stood', async () => {
  const go = trait.verb('go', 'Go.', () => ({ does: (_, me) => (me.leave('It went.'), { told: 'You go.' }) }));
  const definition = defineStage({
    title: 'Square', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are on a square.' } },
    phases: () => [{ kind: 'play', most: 60, verbs: [go()] }],
    things: [trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }))(), trait.thing('stone', 'A stone.', () => ({ what: BLOCK }))()],
    on: {
      appears(stage) {
        for (const cell of stage.square(2)) stage.place('floor', [...cell, -1]);
        const one = stage.jacklings[0]!;
        one.enter([0, 0]);
        stage.hold(one, stage.place('stone', [1, 0, 0]));
      },
    },
  });
  const { act, lines } = played(definition);
  await act(1, 'go');
  assert.ok(!lines.some(line => line.type === 'change' && line.thing.what === 'stage' && typeof line.now.ended === 'string'), 'the scene goes on');
  assert.ok(lines.some(line => line.type === 'change' && line.thing.what === 'block' && JSON.stringify(line.now.at) === '[0,0,0]'));
});

test('where a jackling stands is told once the world has settled: a block it stood on gone, it stands lower', async () => {
  const floor = trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }));
  const step = trait.verb('step', 'Step.', () => ({ does: (stage, me) => {
    stage.remove(stage.block([0, 0, 0])!);
    return { told: stage.standing(me) };
  } }));
  const definition = defineStage({
    title: 'Square', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are on a square.' } },
    phases: () => [{ kind: 'play', most: 60, verbs: [step()] }],
    things: [floor(), trait.thing('stone', 'A stone.', () => ({ what: BLOCK }))()],
    on: {
      appears(stage) {
        for (const cell of stage.square(2)) stage.place('floor', [...cell, -1]);
        stage.place('stone', [0, 0, 0]);
        stage.jacklings[0]!.enter([0, 0]);
      },
    },
  });
  const { act } = played(definition);
  assert.equal(await act(1, 'step'), 'You are on a floor block.');
});
