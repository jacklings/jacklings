// What a jackling holds as it goes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { BLOCK, defineStage, trait, type Stage } from '../src/index.ts';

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

test('a block put into a liquid that carries it on, into the next and then to dry land, stays one block to the record', async () => {
  const put = trait.verb('put', 'Put.', () => ({ does: (stage, me) => (stage.drop(me.hand!, [1, 0, -1]), { told: 'You put it.' }) }));
  const take = trait.verb('take', 'Take.', () => ({ does: (stage, me) => (stage.hold(me, stage.block([0, 1, 0])!), { told: 'You take it.' }) }));
  const water = trait.thing('water', 'Water.', () => ({ what: BLOCK, liquid: true, on: { entered: (stage, { thing, entering }) => {
    const [x] = thing.at!;
    stage.drop(entering!, x === 1 ? [2, 0, -1] : [0, 1, 0]);
    stage.place('water', [x, 0, -1]);
  } } }));
  const definition = defineStage({
    title: 'Square', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are on a square.' } },
    phases: () => [{ kind: 'play', most: 60, verbs: [put(), take()] }],
    things: [water(), trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }))(), trait.thing('stone', 'A stone.', () => ({ what: BLOCK }))()],
    on: {
      appears(stage) {
        for (const cell of stage.square(5)) stage.place('floor', [...cell, -2]);
        for (const cell of stage.square(5)) stage.place(cell[1] === 0 && cell[0] > 0 ? 'water' : 'floor', [...cell, -1]);
        stage.jacklings[0]!.enter([0, 0]);
        stage.hold(stage.jacklings[0]!, stage.place('stone', [0, 1, 0]));
      },
    },
  });
  const { act, ended, things } = played(definition);
  const blocks = (kind: string) => [...things().values()].filter(thing => thing.kind === kind).map(thing => thing.at);
  for (let time = 0; time < 2; time++) {
    assert.equal(await act(1, 'put'), 'You put it.');
    assert.equal(ended(), null);
    assert.deepEqual(blocks('stone'), [[0, 1, 0]]);
    assert.equal(blocks('water').length, 2);
    await act(1, 'take');
  }
});

test('a liquid flows to where it is free beside it, and on once a block in its way is gone; not to where somebody stands, nor over the edge', async () => {
  const open = trait.verb('open', 'Open.', () => ({ does: stage => (stage.remove(stage.block([0, 0, 0])!), { told: 'You open it.' }) }));
  const definition = defineStage({
    title: 'Channel', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are in a channel.' } },
    phases: () => [{ kind: 'play', most: 60, verbs: [open()] }],
    things: [trait.thing('water', 'Water.', () => ({ what: BLOCK, liquid: true }))(), trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }))(), trait.thing('gate', 'A gate.', () => ({ what: BLOCK }))()],
    on: {
      appears(stage) {
        for (const x of [-1, 0, 1, 2, 3]) stage.place('floor', [x, 0, -1]);
        stage.place('gate', [0, 0, 0]);
        stage.place('water', [1, 0, 0]);
        stage.jacklings[0]!.enter([-1, 0]);
      },
    },
  });
  const { act, things } = played(definition);
  const water = () => [...things().values()].filter(thing => thing.kind === 'water').map(thing => thing.at![0]).sort();
  assert.deepEqual(water(), [1, 2, 3]);
  await act(1, 'open');
  assert.deepEqual(water(), [0, 1, 2, 3]);
});

test('the stage is told once what fell: let go in the air, or with nothing under it any more; not what is put where it lies', async () => {
  const fell: string[] = [];
  const act = (name: string, does: (stage: Stage) => void) => trait.verb(name, `${name}.`, () => ({ does: stage => (does(stage), { told: name }) }))();
  const definition = defineStage({
    title: 'Square', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are on a square.' } },
    phases: () => [{ kind: 'play', most: 60, verbs: [
      act('lay', stage => void stage.drop(stage.place('stone', [-1, 0, 0]), [1, 0, 0])),
      act('let', stage => void stage.drop(stage.place('stone', [-1, 0, 0]), [1, 0, 4])),
      act('undermine', stage => stage.remove(stage.block([1, 0, 0])!)),
    ] }],
    things: [trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }))(), trait.thing('stone', 'A stone.', () => ({ what: BLOCK }))()],
    on: {
      appears(stage) {
        for (const cell of stage.square(3)) stage.place('floor', [...cell, -1]);
        stage.jacklings[0]!.enter([0, 0]);
      },
      fell: (_stage, { fallen, by }) => void fell.push(`${by?.id}: ${fallen!.map(({ at }) => at!.join()).join(' ')}`),
    },
  });
  const scene = played(definition);
  await scene.act(1, 'lay');
  assert.deepEqual(fell, []);
  await scene.act(1, 'let');
  assert.deepEqual(fell.splice(0), ['1: 1,0,1']);
  await scene.act(1, 'undermine');
  assert.deepEqual(fell, ['1: 1,0,0']);
});
