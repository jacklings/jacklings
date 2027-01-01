// What lies in growth makes a nest in it, for as long as it lies there.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { NO_LOOKS, type Looks } from '@jacklings/looks';
import { keyOf, type Position, type ThingState } from '@jacklings/record';
import { staging } from '../src/staged.ts';

const looks: Looks = { ...NO_LOOKS, blocks: { stone: { colour: '#777' } }, items: { apple: { colour: '#c33' } }, growths: { barley: { colour: '#dc5' } }, jackling: { colour: '#39c' } };
const barley = Array.from({ length: 5 }, (_, x): ThingState => ({ what: 'growth', kind: 'barley', id: x, at: [x, 0, 0] }));
const stone = (at: Position): ThingState => ({ what: 'block', kind: 'stone', at }), apple: ThingState = { what: 'item', kind: 'apple', id: 9, at: [4, 0, 0] };
const me = (status: string): ThingState => ({ what: 'jackling', id: 1, status, at: [2, 0, 0] });
const stage = staging(looks, () => []);
const grown = (...things: ThingState[]) => stage(new Map([...barley, ...things].map(thing => [keyOf(thing), thing]))).growths;
const nests = (...things: ThingState[]) => grown(...things).map(growth => growth.nests?.map(([x]) => x) ?? []);

test('a block and an item in growth make a nest that its cell and those beside it know', () => {
  assert.deepEqual(nests(stone([1, 0, 0])), [[1], [1], [1], [], []]);
  assert.deepEqual(nests(stone([1, 0, 0]), apple), [[1], [1], [1], [4], [4]]);
  assert.deepEqual(nests(stone([1, 0, 0]), stone([2, 0, 0])), [[1], [1, 2], [1, 2], [2], []]);
});

test('beside growth, under it, or in a hand there is no nest; one who walks through makes none, one who lies dead does', () => {
  const none = barley.map(() => []);
  assert.deepEqual(nests(stone([5, 0, 0]), stone([1, 0, -1]), { what: 'item', kind: 'apple', id: 9, heldBy: 1 }, me('alive')), none);
  assert.deepEqual(nests(me('dead')), [[], [2], [2], [2], []]);
});

test('the growth is the same list while the same lies in it, and as before once that is taken out', () => {
  const before = grown(), stones = stone([1, 0, 0]), nested = grown(stones);
  assert.equal(grown(stones), nested);
  assert.equal(nested[4], before[4]);
  assert.deepEqual(grown().map((growth, at) => growth === before[at]), barley.map(() => true));
});
