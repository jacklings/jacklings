// The recorder bundled into a folder, as the desktop app ships it, run away from the repository.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { create } from '@jacklings/create';
import { fromFile } from '@jacklings/host';
import { bundle } from '../bundle.ts';
import { asker, folderOf, freshHome, MEADOW, until } from './help.ts';

test('a bundled recorder runs from its folder alone: it builds the stages of the project it runs in, and shares one as a file', async () => {
  const out = join(mkdtempSync(join(tmpdir(), 'bundle-')), 'recorder'), home = freshHome(), project = folderOf({ 'package.json': '{}', 'stages/meadow/stage.ts': MEADOW }), folder = join(project, 'stages', 'meadow');
  const notices = await bundle(out);
  assert.deepEqual(['esbuild', 'lucide', 'quickjs-emscripten-core', 'three', '@lobehub/icons-static-svg'].filter(name => !notices.some(one => one.name === name && one.text.includes('ermission'))), [], 'it says the licences of what it holds of others');
  const run = (...args: string[]) => execFileSync(process.execPath, [join(out, 'cli.js'), ...args], { cwd: project, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, JACKLINGS_HOME: home.folder } });
  assert.ok(!readFileSync(join(out, 'cli.js'), 'utf8').includes(join(import.meta.dirname, '..')), 'it says nothing of where it was made');
  assert.match(run('stages'), /^local\/meadow +lent, from .*\n +v1, built with SDK [\d.]+$/m);
  const file = join(home.folder, 'meadow.jackstage');
  assert.match(run('pack', folder, '--out', file), /The stage local\/meadow v1 is in /);
  assert.throws(() => run('install', file), (error: { stderr: string }) => /This is no stage and no lens\./.test(error.stderr), 'one as built here is installed nowhere');
  assert.throws(() => run('pack', folder, '--version', '4'), (error: { stderr: string }) => error.stderr === '--version goes with --author: without it, the file is as built here, local/meadow v1.\n');
  assert.match(run('pack', folder, '--author', 'mia', '--version', '4', '--out', file), /The stage mia\/meadow v4 is in /);
  const built = await fromFile(new Blob([new Uint8Array(readFileSync(file))]));
  assert.deepEqual([built.manifest.id, built.manifest.version, built.card.title], ['mia/meadow', 4, 'Meadow']);
  assert.match(run('install', file), /Installed: the stage mia\/meadow v4\./);
  assert.ok(existsSync(join(home.installed, 'mia', 'meadow.jackstage')));
  assert.match(run('scenes'), /No scenes yet/);
});

/** Every file in a folder, by its path in it, with what it holds. */
const filesIn = (folder: string): Record<string, string> =>
  Object.fromEntries(readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => { const path = join(entry.parentPath, entry.name); return [path.slice(folder.length), readFileSync(path, 'utf8')]; }));

test('a bundled recorder makes a project, the whole of it, as @jacklings/create makes one', async () => {
  const out = join(mkdtempSync(join(tmpdir(), 'bundle-')), 'recorder'), home = freshHome(), parent = mkdtempSync(join(tmpdir(), 'projects-'));
  await bundle(out);
  const child = spawn(process.execPath, [join(out, 'cli.js'), 'serve', '--port', '0'], { env: { ...process.env, JACKLINGS_HOME: home.folder }, stdio: 'ignore' });
  try {
    await until(() => existsSync(home.serving), 'the bundled recorder serves');
    const { port } = JSON.parse(readFileSync(home.serving, 'utf8')) as { port: number }, token = readFileSync(home.token, 'utf8').trim();
    const { status, body } = await asker(() => ({ port, token })).post('/api/projects', { name: 'river', parent });
    assert.deepEqual([status, body], [200, { folder: join(parent, 'river') }]);
    assert.deepEqual(filesIn(join(parent, 'river')), filesIn(create('river', mkdtempSync(join(tmpdir(), 'made-')))));
  } finally {
    child.kill();
  }
});
