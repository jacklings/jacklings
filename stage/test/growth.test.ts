// What grows on the ground, and what a thing needs to be where it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { BLOCK, GROWTH, ITEM, defineStage, trait, type Event, type Stage, type ThingTrait, type Verb } from '../src/index.ts';

const PARAMS = { settings: {}, cast: [{ role: 'jackling', model: '', prompt: '', count: 1 }], saving: 'medium', minutes: 10 } as const;

/** Fertile ground but for (1, 0), its one jackling at (0, 0), and what `builds` puts there. */
const square = (builds: (stage: Stage) => void, verbs: Verb[] = [], things: ThingTrait[] = []) => played(defineStage({
  title: 'Square', about: 'A test.', teaser: 'What grows?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
  roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are on a square.' } },
  phases: () => [{ kind: 'play', verbs }],
  things: [
    ...things,
    trait.thing('soil', 'Soil.', () => ({ what: BLOCK, called: 'soil', falls: false, fertile: true }))(),
    trait.thing('rock', 'Rock.', () => ({ what: BLOCK, called: 'rock', falls: false }))(),
    trait.thing('stone', 'A stone.', () => ({ what: BLOCK, called: 'stone' }))(),
    trait.thing('grass', 'Grass, that needs nothing but ground.', () => ({ what: GROWTH, called: 'grass' }))(),
    trait.thing('crop', 'A crop.', () => ({ what: GROWTH, called: 'crop', needs: { fertile: 'below' }, on: { entered: (_stage, { thing }) => thing.set({ trodden: true }) } }))(),
    trait.thing('ivy', 'Ivy, that needs soil beside it.', () => ({ what: BLOCK, called: 'ivy', falls: false, needs: { fertile: 'beside' } }))(),
    trait.thing('bulb', 'A bulb.', () => ({ what: ITEM, called: 'bulb', needs: { fertile: 'below' } }))(),
  ],
  on: {
    appears(stage) {
      for (const cell of stage.square(5)) stage.place(cell[0] === 1 && cell[1] === 0 ? 'rock' : 'soil', [...cell, -1]);
      builds(stage);
      stage.jacklings[0]!.enter([0, 0]);
    },
  },
}), { seed: 1, params: { ...PARAMS, cast: [...PARAMS.cast] } });

const kinds = (scene: ReturnType<typeof square>) => [...scene.things().values()].flatMap(({ kind }) => (kind && kind !== 'soil' && kind !== 'rock' ? [kind] : [])).sort();
const verb = (name: string, does: (stage: Stage, me: Parameters<NonNullable<Verb['does']>>[1]) => void) =>
  trait.verb(name, 'Does it.', () => ({ does: (stage, me) => (does(stage, me), { told: stage.where(me) }) }))();

test('a thing placed without what it needs is an error that names it, the place and the need', () => {
  for (const [thing, at, need] of [['crop', [1, 0, 0], 'something fertile below'], ['bulb', [1, 0, 0], 'something fertile below'], ['ivy', [0, 1, 3], 'something fertile beside'], ['grass', [0, 1, 2], 'a block below']] as const)
    assert.throws(() => square(stage => stage.place(thing, at)), new RegExp(`${thing} at \\(${at[0]}, ${at[1]}\\) needs ${need}\\.`));
  square(stage => {
    assert.deepEqual([stage.stays('crop', [0, 1, 0]), stage.stays('crop', [1, 0, 0]), stage.stays('grass', [1, 0, 0])], [true, false, true]);
  });
});

test('one walks through a growth, a block in it lies on the ground, and it hears what comes into its place; what grows there next takes its place', async () => {
  const scene = square(stage => { stage.place('crop', [0, 1, 0]); stage.place('crop', [0, 2, 0]); }, [
    verb('go', (stage, me) => stage.move(me, [0, 1])),
    verb('fill', (stage, me) => { stage.hold(me, 'stone'); stage.drop(me.hand!, [0, 2, 0]); }),
    verb('sow', stage => stage.place('grass', [0, 1, 0])),
  ]);
  const crops = () => [...scene.things().values()].filter(thing => thing.kind === 'crop').map(({ at, trodden }) => [String(at), trodden]);
  assert.match(await scene.act(1, 'go'), /on a crop\./);
  await scene.act(1, 'fill');
  assert.deepEqual(crops(), [['0,1,0', true], ['0,2,0', true]]);
  assert.ok([...scene.things().values()].some(thing => thing.kind === 'stone' && String(thing.at) === '0,2,0'));
  await scene.act(1, 'sow');
  assert.deepEqual(kinds(scene), ['crop', 'grass', 'stone']);
});

test('when what a thing needs goes, or is so no more, the thing goes too; a block that lay in it falls', async () => {
  const scene = square(stage => {
    for (const [thing, at] of [['crop', [0, 1, 0]], ['stone', [0, 1, 0]], ['bulb', [0, 2, 0]], ['soil', [2, 1, 0]], ['ivy', [2, 0, 0]], ['grass', [0, -1, 0]]] as const) stage.place(thing, at);
  }, [
    verb('dig', stage => stage.remove(stage.block([0, 1, -1])!)),
    verb('pave', stage => { stage.place('rock', [0, 2, -1]); stage.place('rock', [0, -1, -1]); }),
    verb('clear', stage => stage.remove(stage.block([2, 1, 0])!)),
  ]);
  assert.deepEqual(kinds(scene), ['bulb', 'crop', 'grass', 'ivy', 'stone']);
  await scene.act(1, 'dig');
  assert.deepEqual(kinds(scene), ['bulb', 'grass', 'ivy']);
  await scene.act(1, 'pave');
  assert.deepEqual(kinds(scene), ['grass', 'ivy']);
  await scene.act(1, 'clear');
  assert.deepEqual(kinds(scene), ['grass']);
});

test('a need may be met within a range, at any height; what lacks it and says so stays, and hears once that it lacks it and once that it has it again', async () => {
  const told: string[] = [], tells = (what: string): Event => (_stage, { thing }) => void told.push(`${what} ${thing.at}`);
  const scene = square(stage => {
    stage.place('rock', [1, 0, -2]);
    stage.place('pool', [1, 0, -1]);
    assert.throws(() => stage.place('reed', [-1, 2, 0]), /reed at \(-1, 2\) needs something liquid within 2 steps\./);
    stage.place('reed', [0, 2, 0]);
    for (const cell of [[0, 1, 0], [-1, 2, 0]] as const) stage.place('moss', cell);
  }, [
    verb('far', stage => { stage.place('stone', [-2, -2, 0]); stage.place('stone', [1, 1, 0]); }),
    verb('dry', stage => stage.place('rock', [1, 0, -1])),
    verb('wet', stage => stage.place('pool', [1, 0, -1])),
  ], [
    trait.thing('pool', 'A pool.', () => ({ what: BLOCK, liquid: true }))(),
    trait.thing('reed', 'A reed, that goes without water.', () => ({ what: GROWTH, needs: { liquid: { within: 2 } } }))(),
    trait.thing('moss', 'Moss, that waits for water.', () => ({ what: GROWTH, needs: { liquid: { within: 2 } }, on: { lacks: tells('lacks'), regains: tells('regains') } }))(),
  ]);
  assert.deepEqual(told.splice(0), ['lacks -1,2,0'], 'from the start');
  await scene.act(1, 'far');
  assert.deepEqual(told, []);
  await scene.act(1, 'dry');
  assert.deepEqual([told.splice(0), kinds(scene)], [['lacks 0,1,0'], ['moss', 'moss', 'stone', 'stone']]);
  await scene.act(1, 'wet');
  assert.deepEqual(told.splice(0), ['regains 0,1,0']);
});
