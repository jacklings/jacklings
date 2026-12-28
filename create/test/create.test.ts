// The project `npm create jacklings` makes, by @jacklings/create.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ADDED, create, NAME, nameProblem, problemOf, WRITTEN } from '../create.js';

const INDEX = join(import.meta.dirname, '..', 'cli.js');
const run = (cwd: string, ...args: string[]) => execFileSync(process.execPath, [INDEX, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' });

test('a project is made by its name, its packages of Jacklings of this version, and never over another folder', () => {
  const at = mkdtempSync(join(tmpdir(), 'create-')), { version } = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string };
  assert.match(run(at, 'river', '--no-install'), /jacklings install\n.*npm run garage/s);
  const about = JSON.parse(readFileSync(join(at, 'river', 'package.json'), 'utf8')) as { name: string; dependencies: Record<string, string>; workspaces: string[]; jacklings: { jackpacks: string[] } };
  assert.deepEqual([about.name, about.dependencies['@jacklings/stage']], ['river', `^${version}`]);
  assert.deepEqual(about.jacklings.jackpacks, Object.keys(about.dependencies).filter(name => about.dependencies[name] === '*'), 'it names its JackPacks, which come from the platform');
  assert.deepEqual([about.workspaces, WRITTEN, ADDED], [['jackpacks/*'], 'jackpacks', 'added'], 'npm links each JackPack written in it, for its stages to import');
  assert.ok(existsSync(join(at, 'river', '.gitignore')));
  assert.equal((JSON.parse(readFileSync(join(at, 'river', 'package.json'), 'utf8')) as { devDependencies: Record<string, string> }).devDependencies['@jacklings/docs'], `^${version}`);
  assert.match(readFileSync(join(at, 'river', 'AGENTS.md'), 'utf8'), /node_modules\/@jacklings\/docs\/README\.md/, 'the briefing of AI coding tools points at the docs');
  for (const pointer of ['CLAUDE.md', 'GEMINI.md']) assert.equal(readFileSync(join(at, 'river', pointer), 'utf8'), '@AGENTS.md\n');
  assert.match(readFileSync(join(at, 'river', 'README.md'), 'utf8'), /^# river\n/);
  for (const file of ['README.md', 'AGENTS.md']) assert.match(readFileSync(join(at, 'river', file), 'utf8'), /`jackpacks\/`.*\n?.*`added\/`/s, 'the folders of its JackPacks are named, from the constants');
  assert.deepEqual(readdirSync(join(at, 'river')).sort(), ['.gitignore', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'README.md', 'package.json', 'tsconfig.json'], 'it starts empty: no stage, test or setup');
  assert.throws(() => run(at, 'river'), /There is .*river already/);
  assert.throws(() => run(at, 'River Crossing'), /Which name\?/);
});

test('the name and the folder are checked before a project is made, by the same sentences', () => {
  const at = mkdtempSync(join(tmpdir(), 'create-'));
  assert.ok(!NAME.test('River Crossing') && NAME.test('river-2'));
  assert.equal(nameProblem('river-2'), null);
  assert.equal(problemOf('River Crossing', at), nameProblem('River Crossing'));
  assert.match(nameProblem('River Crossing')!, /Which name\?/);
  assert.equal(problemOf('river', at), null);
  assert.equal(create('river', at), join(at, 'river'));
  assert.ok(existsSync(join(at, 'river', '.gitignore')));
  assert.equal(problemOf('river', at), `There is ${join(at, 'river')} already.`);
  assert.throws(() => create('river', at), { message: `There is ${join(at, 'river')} already.` });
  assert.throws(() => create('River Crossing', at), /Which name\?/);
});

test('create.d.ts declares what create.js exports, by name', async () => {
  const declared = [...readFileSync(join(import.meta.dirname, '..', 'create.d.ts'), 'utf8').matchAll(/^export declare (?:const|function) (\w+)/gm)].map(([, name]) => name);
  assert.deepEqual(declared.sort(), Object.keys(await import('../create.js')).sort());
});
