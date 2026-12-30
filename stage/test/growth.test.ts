// What grows on the ground, and what a thing needs to be where it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { BELOW, BESIDE, BLOCK, GROWTH, ITEM, defineStage, trait, type Cell, type Event, type Need, type Stage, type ThingTrait, type Verb, type Without } from '../src/index.ts';

const PARAMS = { settings: {}, cast: [{ role: 'jackling', model: '', prompt: '', count: 1 }], saving: 'medium', minutes: 10 } as const;

/** Fertile ground but for (1, 0), its one jackling at (0, 0), and what `builds` puts there. */
const square = (builds: (stage: Stage) => void, verbs: Verb[] = [], things: ThingTrait[] = [], perished?: Event) => played(defineStage({
  title: 'Square', about: 'A test.', teaser: 'What grows?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
  roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are on a square.' } },
  phases: () => [{ kind: 'play', verbs }],
  things: [
    ...things,
    trait.thing('soil', 'Soil.', () => ({ what: BLOCK, called: 'soil', falls: false, fertile: true }))(),
    trait.thing('rock', 'Rock.', () => ({ what: BLOCK, called: 'rock', falls: false }))(),
    trait.thing('stone', 'A stone.', () => ({ what: BLOCK, called: 'stone' }))(),
    trait.thing('grass', 'Grass, that needs nothing but ground.', () => ({ what: GROWTH, called: 'grass' }))(),
    trait.thing('crop', 'A crop.', () => ({ what: GROWTH, called: 'crop', needs: [{ is: 'fertile', at: BELOW }], on: { entered: (_stage, { thing }) => thing.set({ trodden: true }) } }))(),
    trait.thing('ivy', 'Ivy, that needs soil beside it.', () => ({ what: BLOCK, called: 'ivy', falls: false, needs: [{ is: 'fertile', at: BESIDE }] }))(),
    trait.thing('bulb', 'A bulb.', () => ({ what: ITEM, called: 'bulb', needs: [{ is: 'fertile', at: BELOW }] }))(),
  ],
  on: {
    appears(stage) {
      for (const cell of stage.square(5)) stage.place(cell[0] === 1 && cell[1] === 0 ? 'rock' : 'soil', [...cell, -1]);
      builds(stage);
      stage.jacklings[0]!.enter([0, 0]);
    },
    ...perished && { perished },
  },
}), { seed: 1, params: { ...PARAMS, cast: [...PARAMS.cast] } });

const kinds = (scene: ReturnType<typeof square>) => [...scene.things().values()].flatMap(({ kind }) => (kind && kind !== 'soil' && kind !== 'rock' ? [kind] : [])).sort();
const verb = (name: string, does: (stage: Stage, me: Parameters<NonNullable<Verb['does']>>[1]) => void) =>
  trait.verb(name, 'Does it.', () => ({ does: (stage, me) => (does(stage, me), { told: stage.where(me) }) }))();

test('a thing placed without what it needs is an error that names it, the place and the need', () => {
  for (const [thing, at, need] of [['crop', [1, 0, 0], 'something fertile below'], ['bulb', [1, 0, 0], 'something fertile below'], ['ivy', [0, 1, 3], 'something fertile beside it'], ['grass', [0, 1, 2], 'a block below']] as const)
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

test('a need looks at the places it names, or so far around them, at their height or, of a cell, at any', () => {
  const plant = (name: string, needs: readonly Need[]) => trait.thing(name, 'A plant.', () => ({ what: GROWTH, needs }))();
  square(stage => {
    stage.place('rock', [1, 0, -2]);
    stage.place('pool', [1, 0, -1]);
    const fits = (thing: string, ...cells: Cell[]) => cells.map(([x, y]) => stage.stays(thing, [x, y, 0]));
    assert.deepEqual(fits('reed', [0, 2], [-1, 2], [-1, 0]), [true, false, true]);
    stage.place('stone', [-1, 0, 0]);
    assert.ok(stage.stays('reed', [-1, 0, 1]), 'a cell is looked at from any height');
    assert.deepEqual([fits('cress', [0, 0], [0, 1], [-1, 1]), stage.stays('cress', [-1, 0, 1])], [[true, true, false], false]);
    assert.deepEqual(fits('sedge', [0, 0], [2, 0]), [true, false]);
    for (const [thing, need] of [['reed', 'liquid within 2 steps'], ['cress', 'liquid below, or within 1 step of there'], ['sedge', 'liquid at (1, 0, -1) from it']] as const)
      assert.throws(() => stage.place(thing, [-2, 2, 0]), { message: `${thing} at (-2, 2) needs something ${need}.` });
  }, [], [
    trait.thing('pool', 'A pool.', () => ({ what: BLOCK, liquid: true }))(),
    plant('reed', [{ is: 'liquid', within: 2 }]), plant('cress', [{ is: 'liquid', at: BELOW, within: 1 }]), plant('sedge', [{ is: 'liquid', at: [[1, 0, -1]] }]),
  ]);
});

test('a need may say what comes of it: worse step by step over time while it is not met, back as many steps once it is; or a rule at once; nothing far off matters', async () => {
  const wet = (without: Without): Need => ({ is: 'liquid', within: 2, without });
  const dries = wet({ every: 100, worse: (stage, { thing }) => void stage.place(thing.kind === 'moss' ? 'dry-moss' : 'dead-moss', thing.at!), better: (stage, { thing }) => void stage.place(thing.kind === 'dead-moss' ? 'dry-moss' : 'moss', thing.at!) });
  const moss = (name: string) => trait.thing(name, 'Moss.', () => ({ what: BLOCK, falls: false, needs: [dries] }))();
  const scene = square(stage => {
    stage.place('rock', [1, 0, -2]);
    stage.place('pool', [1, 0, -1]);
    stage.place('moss', [0, 1, 0]);
    stage.place('fly', [0, 2, 0]);
  }, [
    verb('far', stage => { stage.place('stone', [-2, -2, 0]); stage.place('stone', [1, 1, 0]); }),
    verb('dry', stage => stage.place('rock', [1, 0, -1])),
    verb('wet', stage => stage.place('pool', [1, 0, -1])),
  ], [
    trait.thing('pool', 'A pool.', () => ({ what: BLOCK, liquid: true }))(), moss('moss'), moss('dry-moss'), moss('dead-moss'),
    trait.thing('fly', 'A fly.', () => ({ what: GROWTH, needs: [wet({ worse: (stage, { thing }) => stage.remove(thing, { path: [[0.5, 2.5, 0], [4, 4, 6]], over: 2 }) })] }))(),
  ]);
  const plants = () => kinds(scene).filter(kind => kind !== 'stone' && kind !== 'pool'), after = (seconds: number) => { scene.pass(seconds); return plants(); };
  await scene.act(1, 'far');
  assert.deepEqual(after(130), ['fly', 'moss']);
  await scene.act(1, 'dry');
  assert.deepEqual(plants(), ['moss'], 'one flew away at once');
  assert.deepEqual([after(74), after(52)], [['moss'], ['dry-moss']]);
  await scene.act(1, 'wet');
  assert.deepEqual([after(74), after(52), after(80)], [['dry-moss'], ['moss'], ['moss']]);
  await scene.act(1, 'dry');
  assert.deepEqual([after(126)], [['dry-moss']]);
});

test('the stage hears once what went for what it needs, where it was and what it lost; not what a rule or a verb took away', async () => {
  const heard: string[] = [];
  const scene = square(stage => {
    for (const [thing, at] of [['crop', [0, 1, 0]], ['grass', [0, -1, 0]], ['soil', [2, 1, 0]], ['ivy', [2, 0, 0]], ['crop', [0, 2, 0]]] as const) stage.place(thing, at);
  }, [
    verb('dig', stage => [[0, 1, -1], [0, -1, -1], [2, 1, 0]].forEach(([x, y, z]) => stage.remove(stage.block([x!, y!, z!])!))),
    verb('mow', stage => stage.remove(stage.growth([0, 2, 0])!)),
  ], [], (_stage, { perished = [] }) => void heard.push(...perished.map(({ thing, lost }) => `${thing.kind} ${thing.at!.join()} ${lost}`)));
  await scene.act(1, 'mow');
  assert.deepEqual(heard, []);
  await scene.act(1, 'dig');
  assert.deepEqual(heard.sort(), ['crop 0,1,0 the ground under it', 'grass 0,-1,0 the ground under it', 'ivy 2,0,0 what it needs']);
});
