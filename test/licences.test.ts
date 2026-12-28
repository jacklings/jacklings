// Every package here says its licence and brings its text, LICENSE.md and README.md name it rightly, and what is under MIT
// reaches nothing that is not.

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { test } from 'node:test';
import { PACKAGES, reaching } from '../packages.ts';

const ROOT = join(import.meta.dirname, '..');
const TITLES: Record<string, string> = { MIT: 'MIT License', 'FSL-1.1-MIT': '# Functional Source License, Version 1.1, MIT Future License' };

test('every package names its licence and brings its text, the same for all under it', () => {
  const texts = new Map<string, string>();
  for (const { folder, about } of PACKAGES) {
    const text = readFileSync(join(folder, 'LICENSE'), 'utf8'), licence = about.license ?? '';
    assert.equal(text.split('\n')[0], TITLES[licence], about.name);
    assert.equal(text, texts.get(licence) ?? text, about.name);
    texts.set(licence, text);
  }
});

test('LICENSE.md and README.md name every package under its licence', () => {
  for (const page of ['LICENSE.md', 'README.md']) {
    const rows = [...readFileSync(join(ROOT, page), 'utf8').matchAll(/^\| (\[`.+?) \| (MIT|FSL-1\.1-MIT)\b/gm)];
    const said = rows.flatMap(([, folders, licence]) => [...folders!.matchAll(/\(([\w-]+)\/LICENSE\)/g)].map(([, folder]) => `${folder} ${licence}`));
    assert.deepEqual(said.sort(), PACKAGES.map(({ folder, about }) => `${basename(folder)} ${about.license}`).sort(), page);
  }
});

test('nothing under MIT depends on or imports a package that is not', () => {
  assert.deepEqual(PACKAGES.flatMap(one => reaching(one)), []);
});

test('a package under MIT that reaches one that is not is found, however it does; a test may', () => {
  const folder = mkdtempSync(join(tmpdir(), 'licence-'));
  const reached = (files: Record<string, string>, about: object = {}) => {
    for (const [file, code] of Object.entries(files)) writeFileSync(join(folder, file), code);
    return reaching({ folder, about: { name: '@jacklings/mine', license: 'MIT', ...about } }).map(line => line.replace(`${folder}/`, ''));
  };
  try {
    assert.deepEqual(reached({ 'a.ts': "import { stage } from '@jacklings/stage';" }), []);
    assert.deepEqual(reached({ 'a.ts': '' }, { peerDependencies: { '@jacklings/engine': '*', '@jacklings/stage': '*' }, devDependencies: { '@jacklings/pack': '*' } }), ['@jacklings/mine depends on @jacklings/engine']);
    assert.deepEqual(reached({ 'a.ts': "import type { X } from '@jacklings/engine/test';" }), ['a.ts imports @jacklings/engine']);
    assert.deepEqual(reached({ 'a.ts': 'export const a: import("@jacklings/player").Player;' }), ['a.ts imports @jacklings/player']);
    assert.deepEqual(reached({ 'a.ts': `import '${relative(folder, join(ROOT, 'pack', 'src', 'index.ts'))}';` }), ['a.ts imports @jacklings/pack']);
    assert.deepEqual(reached({ 'a.ts': '', 'b.md': "Text\n\n```ts\nimport { x } from '@jacklings/recorder';\n```\n" }), ['b.md imports @jacklings/recorder']);
    assert.deepEqual(reached({ 'a.ts': '', 'b.md': "```ts\nimport { test } from 'node:test';\nimport { x } from '@jacklings/engine';\n```\n" }), []);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
