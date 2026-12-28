// The brands as built: a small module of their own, which the player takes them from.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { build } from 'esbuild';

const DIST = join(import.meta.dirname, '..', 'dist');

test('the brands bring neither the player nor three.js, and the player holds no second copy of them', async () => {
  const loaded = async (entry: string) => {
    const { metafile } = await build({ metafile: true, write: false, absWorkingDir: DIST, entryPoints: [entry], bundle: true, format: 'esm', external: ['three', 'three/*'], logLevel: 'silent' });
    const inputs = Object.entries(metafile.inputs);
    return { files: inputs.map(([file]) => file).sort(), three: inputs.some(([, { imports }]) => imports.some(({ path }) => path.startsWith('three'))) };
  };
  assert.deepEqual(await loaded('brands.js'), { files: ['brands.js'], three: false });
  assert.deepEqual(await loaded('player.js'), { files: ['brands.js', 'player.js'], three: true });
  const marks = Object.values(JSON.parse(readFileSync(join(DIST, '..', 'src', 'marks.json'), 'utf8')) as Record<string, string>).map(mark => / d="([^"]{20})/.exec(mark)![1]!);
  const [brands, player] = ['brands.js', 'player.js'].map(file => readFileSync(join(DIST, file), 'utf8')) as [string, string];
  assert.ok(marks.every(mark => brands.includes(mark)));
  assert.ok(!marks.some(mark => player.includes(mark)));
});

test('the brands say whose the marks are, and point to the licences', async () => {
  const { MARKS_NOTICE } = await import('../src/brands.ts');
  const built = readFileSync(join(DIST, 'brands.js'), 'utf8');
  assert.ok(built.includes(MARKS_NOTICE));
  assert.match(built, /player\.js\.LEGAL\.txt/);
});
