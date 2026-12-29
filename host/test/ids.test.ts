// How what is on a shelf is called.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isId } from '../src/index.ts';

test('a stage and a lens are called author/name, a JackPack by its npm name with its author', () => {
  for (const shelf of ['stage', 'lens'] as const) {
    assert.ok(isId(shelf, 'mia/tall-tower2'));
    for (const id of ['mia', 'mia/a/b', '@mia/tower', 'mia/Tower', 'mia/a.b', 'mia/', undefined]) assert.ok(!isId(shelf, id), String(id));
  }
  for (const id of ['@mia/fences', '@mia/a.b_c~d', '@~mia/x']) assert.ok(isId('jackpack', id), id);
  for (const id of ['fences', 'mia/fences', '@mia/.x', '@mia/Fences', '@mia/a/b', `@mia/${'x'.repeat(214)}`, null]) assert.ok(!isId('jackpack', id), String(id));
});
