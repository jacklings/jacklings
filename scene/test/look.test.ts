// A jackling's look, in words: drawn by its name.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { LOOK_PARTS, apart, drawn, isLook, jacklingLook } from '../src/index.ts';

test('a name always draws the same look, and names draw every kind there is', () => {
  assert.deepEqual(jacklingLook('Avet'), jacklingLook('Avet'));
  const looks = Array.from({ length: 400 }, (_, number) => jacklingLook(`Jackling ${number + 1}`));
  for (const part of ['hat', 'glasses', 'head', 'body'] as const) assert.deepEqual([...new Set(looks.map(look => look[part]))].sort(), [...LOOK_PARTS[part]].sort(), part);
  assert.ok(new Set(looks.map(look => JSON.stringify(look))).size > 150, 'names draw few looks');
});

test('a new kind in a list takes some names, and every other name keeps the kind it had', () => {
  const NAMES = Array.from({ length: 400 }, (_, number) => `Jackling ${number + 1}`), HATS = ['top', 'cap', 'beanie'], MORE = ['crown', ...HATS];
  const first = (name: string, hats: string[]) => drawn(name, 'hat', hats)[0];
  const moved = NAMES.filter(name => first(name, MORE) !== first(name, HATS));
  assert.ok(moved.every(name => first(name, MORE) === 'crown'));
  assert.ok(moved.length > 60 && moved.length < 140, `${moved.length} of 400 took the new one`);
  assert.deepEqual(NAMES.map(name => first(name, [...HATS].reverse())), NAMES.map(name => first(name, HATS)));
});

test('a name has its colour, and a jackling whose colour is too near one taken already goes on round the wheel', () => {
  assert.equal(jacklingLook('Avet').colour, jacklingLook('Avet').colour);
  assert.match(jacklingLook('Avet').colour, /^#[0-9a-f]{6}$/);
  assert.ok(new Set(Array.from({ length: 100 }, (_, number) => jacklingLook(`Jackling ${number}`).colour)).size > 60, 'names have few colours');
  const other = jacklingLook('Avet', [jacklingLook('Avet').colour]);
  assert.ok(apart(other.colour, jacklingLook('Avet').colour) > 89);
  assert.ok(apart(jacklingLook('Jackling 3', [jacklingLook('Jackling 1').colour]).colour, jacklingLook('Jackling 1').colour) > 89, 'two whose names are as good as the same colour');
  assert.deepEqual({ ...other, colour: '' }, { ...jacklingLook('Avet'), colour: '' }, 'only the colour gives way');
  const taken: string[] = [];
  for (const name of ['Avet', 'Belu', 'Cobu', 'Dask', 'Efin', 'Gufa', 'Hesk', 'Ibet', 'Juvo', 'Kesu', 'Lesk', 'Mirt']) {
    const { colour } = jacklingLook(name, taken);
    assert.ok(taken.every(other => apart(other, colour) >= (taken.length < 3 ? 60 : 39)), `${colour}, the ${taken.length + 1}. of ${taken}`);
    taken.push(colour);
  }
});

test('a look from a file is one only with a kind there is for every part, and a colour', () => {
  assert.ok(isLook(jacklingLook('Avet')));
  for (const not of [null, 'top', {}, { ...jacklingLook('Avet'), hat: 'crown' }, { ...jacklingLook('Avet'), colour: 'red' }, { ...jacklingLook('Avet'), colour: undefined }]) assert.ok(!isLook(not));
});
