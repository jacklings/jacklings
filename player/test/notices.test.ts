// The licences of what a build holds of others.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { MARKS_NOTICE } from '../src/marks.ts';
import { asText, filesBuiltIn, noticesOf, NOTICES, readNotices, together, SOUND_NOTICES } from '../src/notices.ts';

const ROOT = mkdtempSync(join(tmpdir(), 'notices-'));
/** A package installed, by its files; answers a file of it. */
function installed(name: string, about: object, files: Record<string, string> = {}): string {
  const folder = join(ROOT, 'node_modules', name);
  for (const [file, text] of Object.entries({ ...files, 'package.json': JSON.stringify({ name, version: '1.0.0', ...about }) })) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), text);
  }
  return join(folder, 'lib', 'index.js');
}

test('each package once, with the texts it brings; a file of one\'s own is of none', () => {
  const files = [installed('b', { license: 'MIT' }, { 'LICENSE.md': 'MIT, by B\n' }), installed('@a/a', { license: 'Apache-2.0' }, { LICENSE: 'Apache', 'NOTICE.txt': 'A said so' })];
  assert.deepEqual(noticesOf([...files, ...files, join(ROOT, 'src', 'own.ts')]), [
    { name: '@a/a', version: '1.0.0', licence: 'Apache-2.0', text: 'Apache\n\nA said so' }, { name: 'b', version: '1.0.0', licence: 'MIT', text: 'MIT, by B' },
  ]);
  assert.throws(() => noticesOf([join(ROOT, 'src', 'own.ts')]), /No package was found/);
});

test('one under MIT that brings no text gets the standard one, with its own copyright line, else its author', () => {
  const text = (name: string, about: object, files = {}) => noticesOf([installed(name, { license: 'MIT', ...about }, files)])[0]!.text;
  assert.match(text('said', {}, { 'README.md': 'Copyright © 2023 [Mia][mia]. <br />\n' }), /^MIT License\n\nCopyright © 2023 Mia\n\nPermission is hereby granted/);
  assert.match(text('written', { author: 'Mia <mia@example.com>' }), /\nCopyright \(c\) Mia\n/);
  assert.match(text('nobody', {}), /\nCopyright \(c\) the authors of nobody\n/);
});

test('a licence that is not permissive, or none, or one with no text to give, fails', () => {
  const of = (name: string, about: object, files = { LICENSE: 'x' }) => () => noticesOf([installed(name, about, files)]);
  for (const license of ['GPL-3.0', 'LGPL-2.1-or-later', 'MPL-2.0', 'MIT AND GPL-2.0', 'UNLICENSED', undefined]) assert.throws(of('strict', { license }), /strict 1\.0\.0 is under .*to be decided first/);
  assert.doesNotThrow(of('either', { license: '(MIT OR GPL-2.0)' }));
  assert.throws(of('textless', { license: 'ISC' }, {} as never), /textless brings no text of its licence, ISC/);
});

test('one of our own gives the licences of what is built into it, not itself', () => {
  const lent = [{ name: 'icons', version: '2.0.0', licence: 'ISC', text: 'by I' }];
  assert.deepEqual(noticesOf([installed('@jacklings/player', { license: 'FSL-1.1-MIT' }, { [NOTICES]: JSON.stringify(lent) })]), lent);
  assert.equal(together(lent, lent).length, 1);
});

test('of what esbuild read, only what it wrote counts', () => {
  assert.deepEqual(filesBuiltIn({ outputs: { 'a.js': { inputs: { 'in.js': { bytesInOutput: 3 }, 'shaken.js': { bytesInOutput: 0 } } } } }, '/x'), [join('/x', 'in.js')]);
});

test('the player as built brings the full licences of the icons, the marks and the sounds in it', () => {
  const folder = join(import.meta.dirname, '..'), notices = readNotices(join(folder, NOTICES)), text = readFileSync(join(folder, 'dist', 'player.js.LEGAL.txt'), 'utf8');
  assert.deepEqual(notices.map(one => one.name), ['@lobehub/icons-static-svg', ...SOUND_NOTICES.map(one => one.name), 'lucide']);
  assert.equal(text, asText(notices));
  for (const [where, said] of [['its licences', text], ['its README', readFileSync(join(folder, 'README.md'), 'utf8')]] as const) assert.ok(said.includes(MARKS_NOTICE), `${where} say whose the marks are`);
  assert.match(text, /Copyright © 2023 LobeHub\n\nPermission is hereby granted/);
  assert.match(text, /ISC License[^]*Lucide[^]*Permission to use, copy, modify/);
});
