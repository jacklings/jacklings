// The AI programs run as they are: an npm script with the computer's own node, found on the PATH, anything else as itself.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { programsIn } from '../src/programs.ts';

const posix = { skip: process.platform === 'win32' && 'a shell script' };

/** A folder with a program in it, a shell script that says how it was called. */
function fake(name: string, script = `echo "${name} $@"`): string {
  const folder = mkdtempSync(join(tmpdir(), 'fake-'));
  writeFileSync(join(folder, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return folder;
}

function installed(bins: Record<string, string | Record<string, string>>): string {
  const folder = mkdtempSync(join(tmpdir(), 'programs-')), tools = join(folder, 'tools');
  mkdirSync(tools, { recursive: true });
  writeFileSync(join(tools, 'package.json'), JSON.stringify({ dependencies: Object.fromEntries(Object.keys(bins).map(name => [name, '1.0.0'])) }));
  for (const [npmPackage, bin] of Object.entries(bins)) {
    mkdirSync(join(tools, 'node_modules', npmPackage), { recursive: true });
    writeFileSync(join(tools, 'node_modules', npmPackage, 'package.json'), JSON.stringify({ name: npmPackage, bin }));
  }
  return folder;
}

test('an npm script runs with the node on its PATH', posix, async () => {
  const folder = installed({ greeter: { greet: 'greet.js' } }), script = join(folder, 'tools', 'node_modules', 'greeter', 'greet.js');
  writeFileSync(script, '#!/usr/bin/env node\n');
  const { code, out } = await programsIn(folder).run('greet', ['hello'], { env: { PATH: [fake('node'), process.env.PATH].join(delimiter) } });
  assert.equal(code, 0, out);
  assert.equal(out.trim(), `node ${script} hello`);
});

test('an npm program that is no script, like a native binary, runs as itself', posix, async () => {
  const folder = installed({ native: { native: 'bin/native.exe' } }), bin = join(folder, 'tools', 'node_modules', 'native', 'bin');
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, 'native.exe'));
  const { code, out } = await programsIn(folder).run('native', ['-e', 'console.log("hello")'], { env: { PATH: fake('node') } });
  assert.equal(code, 0, out);
  assert.equal(out.trim(), 'hello');
});

test('a terminal starts our npm script with node, our binary as itself, and the person\'s own by its name', posix, () => {
  const folder = installed({ greeter: { greet: 'greet.js' }, native: 'native.exe' }), modules = join(folder, 'tools', 'node_modules');
  writeFileSync(join(modules, 'greeter', 'greet.js'), '#!/usr/bin/env node\n');
  symlinkSync(process.execPath, join(modules, 'native', 'native.exe'));
  const programs = programsIn(folder);
  assert.deepEqual(programs.terminal('greet'), { argv: ['node', join(modules, 'greeter', 'greet.js')] });
  assert.deepEqual(programs.terminal('native'), { argv: [join(modules, 'native', 'native.exe')] });
  assert.deepEqual(programs.terminal('sh'), { argv: ['sh'] });
});

test('a lone npm bin answers only to its package\'s name, without its scope', () => {
  const folder = installed({ '@maker/coder': 'coder.js' });
  writeFileSync(join(folder, 'tools', 'node_modules', '@maker', 'coder', 'coder.js'), '#!/usr/bin/env node\n');
  const programs = programsIn(folder);
  assert.equal(programs.terminal('coder').argv.at(-1), join(folder, 'tools', 'node_modules', '@maker', 'coder', 'coder.js'));
  assert.deepEqual(programs.terminal('other'), { argv: ['other'] });
});

test('an AI program is installed with the npm on the PATH, into the folder\'s tools', posix, async t => {
  const folder = mkdtempSync(join(tmpdir(), 'programs-')), said = join(folder, 'said');
  const path = process.env.PATH;
  t.after(() => { process.env.PATH = path; });
  process.env.PATH = fake('npm', `echo "$@" > '${said}'`);
  await programsIn(folder).install('@maker/coder');
  const tools = join(folder, 'tools');
  assert.equal(readFileSync(said, 'utf8').trim(), `install --prefix ${tools} --no-fund --no-audit @maker/coder@latest`);
  process.env.PATH = fake('npm', 'echo broken >&2; exit 1');
  await assert.rejects(programsIn(folder).install('@maker/coder'), /^Error: Installing @maker\/coder did not work\.\nbroken$/);
});
