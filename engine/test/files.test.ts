// What is kept is written whole: killed at any moment, there is what was before or what is new; what is left beside is cleared.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { clearLeft, folderWhole, making, writeWhole } from '../src/files.ts';

const folderFor = () => mkdtempSync(join(tmpdir(), 'files-'));
const posix = { skip: process.platform === 'win32' && 'no such modes' };
/** A process number nothing runs under: that of one that has ended. */
const gone = async () => {
  const child = spawn(process.execPath, ['-e', '']);
  await new Promise(ended => child.once('exit', ended));
  return child.pid!;
};

test('a process killed while it writes a file again and again leaves a whole one, and the next write clears what it left', async () => {
  const folder = folderFor(), file = join(folder, 'state.json'), size = 3_000_000;
  writeWhole(file, 'a'.repeat(size));
  const code = `import { writeWhole } from ${JSON.stringify(new URL('../src/files.ts', import.meta.url).href)};
    console.log('writes'); for (let i = 0; ; i++) writeWhole(${JSON.stringify(file)}, 'bc'[i % 2].repeat(${size}));`;
  for (let round = 0; round < 8; round++) {
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise(said => child.stdout.once('data', said));
    await sleep(5 + round * 7);
    child.kill('SIGKILL');
    await new Promise(ended => child.once('exit', ended));
    assert.match(readFileSync(file, 'utf8'), /^(a+|b+|c+)$/);
    assert.equal(statSync(file).size, size);
  }
  writeWhole(file, 'last');
  assert.deepEqual([readdirSync(folder), readFileSync(file, 'utf8')], [['state.json'], 'last']);
});

test('a write that fails leaves what was there, and nothing beside it', () => {
  const folder = folderFor(), file = join(folder, 'state.json');
  mkdirSync(join(file, 'in the way'), { recursive: true });
  assert.throws(() => writeWhole(file, 'new'));
  assert.deepEqual([readdirSync(folder), readdirSync(file)], [['state.json'], ['in the way']]);
  assert.throws(() => folderWhole(file, at => { writeFileSync(join(at, 'half'), ''); throw new Error('cut'); }), /cut/);
  assert.deepEqual([readdirSync(folder), readdirSync(file)], [['state.json'], ['in the way']]);
});

test('a file keeps who may read it, or gets what is asked; a link is replaced, not written through', posix, () => {
  const folder = folderFor(), file = join(folder, 'new', 'run.sh'), other = join(folder, 'other');
  const mode = (path: string) => statSync(path).mode & 0o777;
  writeWhole(file, 'one');
  chmodSync(file, 0o755);
  writeWhole(file, 'two');
  assert.equal(mode(file), 0o755);
  writeWhole(file, 'three', 0o600);
  assert.equal(mode(file), 0o600);
  symlinkSync(file, other);
  writeWhole(other, 'four');
  assert.deepEqual([readFileSync(file, 'utf8'), readFileSync(other, 'utf8')], ['three', 'four']);
});

test('what processes that are gone were making is cleared, what one still makes is not; a folder being replaced is put back, or its old one goes', async () => {
  const folder = folderFor(), pid = await gone(), put = (...path: string[]) => { mkdirSync(join(folder, ...path), { recursive: true }); return path[0]!; };
  const mine = put(making('scene')), running = put(`scene.jacklings-${process.ppid}-0a1b2c3d-1`), before = put(`scene.jacklings-${process.pid}-0a1b2c3d-1`);
  const left = put(`scene.jacklings-${pid}-0a1b2c3d-1`, 'half');
  put('one.jacklings-replaced', 'old');
  put('two', 'new');
  put('two.jacklings-replaced', 'old');
  put('a file of the person');
  clearLeft(folder);
  assert.deepEqual(readdirSync(folder).sort(), ['a file of the person', 'one', mine, running, 'two'].sort());
  assert.ok(!existsSync(join(folder, left)) && !existsSync(join(folder, before)));
  assert.deepEqual([readdirSync(join(folder, 'one')), readdirSync(join(folder, 'two'))], [['old'], ['new']]);
  clearLeft(join(folder, 'nowhere'));
});

test('a folder is made whole in the place of one that is there', () => {
  const folder = folderFor(), place = join(folder, 'scene');
  for (const name of ['one', 'two']) folderWhole(place, at => writeFileSync(join(at, name), name));
  assert.deepEqual([readdirSync(folder), readdirSync(place)], [['scene'], ['two']]);
});
