// A trait brings what it needs: a stage has it all by picking the trait.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { box, shape, type StageLook } from '@jacklings/looks';
import { BLOCK, ITEM, defineStage, trait, wait, type Maker, type ShapeTrait, type ThingTrait } from '../src/index.ts';

const crown = trait.shape('crown', 'A green crown.', ({ size = 12 }: { size?: number } = {}) => ({ shape: shape([box([size, size, size], [0, 0, 0])]) }));
const wood = trait.thing('wood', 'Wood.', () => ({ what: BLOCK, called: 'block of wood' }));
const apple: Maker<ThingTrait, []> = trait.thing('apple', 'An apple.', () => ({ what: ITEM, brings: [tree] }));
const tree = trait.thing('tree', 'A tree.', ({ tall = 1 }: { tall?: number } = {}) => ({ what: BLOCK, called: `tree ${tall} high`, look: { shape: crown() }, brings: [wood, apple] }));
const named = trait.verb('named', 'Be named.', () => ({ does: () => ({ told: 'Named.' }) }));
const bell = trait.thing('bell', 'A bell.', ({ tone }: { tone: string }) => ({ what: ITEM, called: `${tone} bell` }));
// @ts-expect-error A maker that needs options is brought with them.
trait.thing('belfry', 'A belfry.', () => ({ what: BLOCK, brings: [bell] }));
const tower = trait.thing('tower', 'A tower.', () => ({ what: BLOCK, brings: [bell({ tone: 'high' })] }));
const church = trait.thing('church', 'A church.', () => ({ what: BLOCK, brings: [bell({ tone: 'low' })] }));

const grove = (things: ThingTrait[], shapes: ShapeTrait[] = []) => defineStage({
  title: 'Grove', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
  phases: () => [{ kind: 'play', most: 60, verbs: [named(), wait()] }, { kind: 'after', most: 60, verbs: [wait()] }],
  things, shapes,
});

test('a stage has the traits it picks and those they bring, each once, also when they bring each other', () => {
  const traits = grove([tree()]).traits.map(one => `${one.kind} ${one.name}`).sort();
  assert.deepEqual(traits, ['shape crown', 'thing apple', 'thing tree', 'thing wood', 'verb named', 'verb wait']);
});

test('a trait the stage picks with options is the one it has: what brings it brings it as it usually is, and gives way', () => {
  const stage = grove([apple(), tree({ tall: 3 })]);
  assert.equal((stage.traits.find(one => one.name === 'tree') as ThingTrait).called, 'tree 3 high');
});

test('one maker makes one trait of the same options: left out, they are none; two of one name picked are refused', () => {
  assert.equal(tree(), tree());
  assert.equal(tree(), tree({}));
  assert.equal(tree({ tall: 2 }), tree({ tall: 2 }));
  assert.notEqual(tree({ tall: 2 }), tree({ tall: 3 }));
  assert.throws(() => grove([tree({ tall: 2 }), tree({ tall: 3 })]), /Two different things are called "tree"/);
});

test('what it is for is the maker\'s: the same whatever its options', () => {
  assert.deepEqual([bell.kind, bell.name, bell.about], ['thing', 'bell', 'A bell.']);
  assert.equal(bell({ tone: 'high' }).about, 'A bell.');
});

test('a trait that needs options is brought with them', () => {
  assert.equal((grove([tower()]).traits.find(one => one.name === 'bell') as ThingTrait).called, 'high bell');
});

test('two traits that bring different ones of a name are refused, naming both; the one the stage picks is the one it has', () => {
  assert.throws(() => grove([tower(), church()]), /The thing "bell" is brought twice, differently: by the thing "tower" and by the thing "church"\. Pick the one the stage has\./);
  assert.equal((grove([tower(), church(), bell({ tone: 'mid' })]).traits.find(one => one.name === 'bell') as ThingTrait).called, 'mid bell');
});

test('the shapes things wear are in the looks, by their names: a shape the stage picks with options is the one all wear', () => {
  const looks = grove([tree()]).looks({});
  assert.deepEqual([Object.keys(looks.shapes), looks.blocks.tree?.shape], [['crown'], 'crown']);
  const big = crown({ size: 16 });
  assert.deepEqual(grove([tree()], [big]).looks({}).shapes.crown, big.shape);
});

test('a trait adds to the stage itself: its look says which facts are drawn, and its events happen beside the stage\'s own', () => {
  const tide = trait.effect('tide', 'The tide.', () => ({ look: { shows: [] }, stage: { look: { sea: 'tide' }, on: { appears: stage => stage.set({ tide: 1 }) } } }));
  const shore = (look: StageLook) => defineStage({
    title: 'Shore', about: 'A test.', teaser: 'Who swims?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    phases: () => [{ kind: 'play', most: 60, verbs: [wait()] }], effects: [tide()], look, on: { appears: stage => stage.set({ built: stage.fact('tide') }) },
  });
  assert.deepEqual(shore({ light: 'light', sea: 'tide' }).looks({}).stage, { sea: 'tide', light: 'light' });
  const things = [...played(shore({})).things().values()];
  assert.deepEqual(things.filter(thing => thing.what === 'stage').map(({ tide, built }) => ({ tide, built })), [{ tide: 1, built: 1 }]);
  assert.throws(() => shore({ sea: 'depth' }).looks({}), /The look of the stage has two "sea": of the effect "tide" and of the stage\./);
});
