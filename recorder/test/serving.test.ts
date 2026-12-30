// One recorder per home: the one that serves a home says so there and is found by it; another on that home is refused,
// one on another home is not, and what a recorder that is gone left there is no obstacle.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { serve, type Serving } from '../src/api.ts';
import type { Home } from '../src/home.ts';
import { Recorder } from '../src/recorder.ts';
import { AlreadyServed, running, type Running } from '../src/serving.ts';
import { CLI, endJacklings, fakeAis, folderOf, freshHome, jacklings, MEADOW, until } from './help.ts';

const home = freshHome();
let serving: Serving, at: Running, said: string;

const opened = (where: Home) => Recorder.open({ says: () => {}, home: where, ais: fakeAis().ais, browser: null });
const gonePid = () => spawnSync(process.execPath, ['-e', '']).pid!;

before(async () => {
  serving = await serve(await opened(home), 0);
  at = { port: serving.port, pid: process.pid, token: readFileSync(home.token, 'utf8').trim() };
  said = readFileSync(home.serving, 'utf8');
});
after(() => {
  endJacklings();
  serving.stop('The test is over.');
});

test('the recorder that serves a home says so there, and is found by it only while it answers there as the run it names', async () => {
  assert.deepEqual(await running(home), at);
  assert.deepEqual(JSON.parse(said), { port: serving.port, pid: process.pid, run: serving.run });
  assert.equal(statSync(home.serving).mode & 0o777, 0o600);
  try {
    writeFileSync(home.serving, JSON.stringify({ ...JSON.parse(said), pid: gonePid() }));
    assert.equal(await running(home), null, 'its process is gone');
    const other = await serve(await opened(freshHome()), 0);
    writeFileSync(home.serving, JSON.stringify({ ...JSON.parse(said), port: other.port }));
    assert.equal(await running(home), null, 'another recorder, of another run, answers there');
    other.stop('Not this one.');
    writeFileSync(home.serving, 'half a');
    assert.equal(await running(home), null);
  } finally {
    writeFileSync(home.serving, said);
  }
});

test('the token goes to no other program that answers on the port a stale serving.json names', async () => {
  const authorizations: (string | undefined)[] = [];
  const stranger = createServer((request, answer) => {
    authorizations.push(request.headers.authorization);
    answer.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ recorder: true, run: 'someone else' }));
  });
  await new Promise<void>(done => stranger.listen(0, '127.0.0.1', done));
  try {
    writeFileSync(home.serving, JSON.stringify({ ...JSON.parse(said), port: (stranger.address() as AddressInfo).port }));
    assert.equal(await running(home), null);
    assert.deepEqual(authorizations, [undefined], 'it was asked who it is, without the token');
  } finally {
    stranger.close();
    writeFileSync(home.serving, said);
  }
});

test('a second recorder on the home is refused, by the code that serves and by jacklings serve, and the first keeps serving', async () => {
  const refused = await serve(await opened(home), 0).catch((error: Error) => error);
  assert.ok(refused instanceof AlreadyServed);
  assert.deepEqual([refused.pid, refused.port], [process.pid, serving.port]);
  const second = jacklings(home.folder, ['serve', '--port', '0']);
  assert.equal(await second.ended, 1);
  assert.equal(second.said().trim(), `A recorder serves ${home.folder} already (process ${process.pid}, at http://127.0.0.1:${serving.port}/): use that one, or give this one its own JACKLINGS_HOME.`);
  assert.equal(readFileSync(home.serving, 'utf8'), said);
  assert.deepEqual(await running(home), at);
});

test('of two recorders that start on a home at once, one serves and the other is refused, also where one that is gone left its file', async () => {
  for (const left of [null, { port: 1, pid: gonePid(), run: 'gone' }]) {
    const where = freshHome();
    if (left) writeFileSync(where.serving, JSON.stringify(left));
    const started = await Promise.allSettled([serve(await opened(where), 0), serve(await opened(where), 0)]);
    const served = started.flatMap(one => one.status === 'fulfilled' ? [one.value] : []);
    const refused = started.flatMap(one => one.status === 'rejected' ? [one.reason] : []);
    assert.equal(served.length, 1, `one serves${left ? ' over what was left' : ''}`);
    assert.ok(refused[0] instanceof AlreadyServed);
    assert.equal((await running(where))?.port, served[0]!.port);
    served[0]!.stop('Done.');
    assert.equal(existsSync(where.serving), false, 'its end ends the saying');
  }
});

test('recorders on two homes serve side by side, each found in its own', async () => {
  const other = freshHome(), beside = await serve(await opened(other), 0);
  try {
    assert.deepEqual([(await running(home))?.port, (await running(other))?.port], [serving.port, beside.port]);
  } finally {
    beside.stop('Done.');
  }
});

test('a serving.json that a recorder that is gone left does not keep jacklings serve from serving', async () => {
  const where = freshHome();
  writeFileSync(where.serving, JSON.stringify({ port: serving.port, pid: gonePid(), run: 'gone' }));
  const { child, said: told, ended } = jacklings(where.folder, ['serve', '--port', '0']);
  await until(() => told().includes('listens at'), 'it serves');
  assert.equal((await running(where))?.pid, child.pid);
  child.kill('SIGTERM');
  assert.equal(await ended, 0);
  assert.equal(existsSync(where.serving), false);
});

test('jacklings serve --with-parent ends when its stdin closes, as the app that started it ends, even killed', async () => {
  const where = freshHome();
  const child = spawn(process.execPath, [CLI, 'serve', '--port', '0', '--with-parent'], { env: { ...process.env, JACKLINGS_HOME: where.folder }, stdio: ['pipe', 'pipe', 'pipe'] });
  let told = '';
  child.stdout.on('data', part => told += part);
  const ended = new Promise(done => child.on('exit', done));
  await until(() => told.includes('listens at'), 'it serves');
  child.stdin.end();
  assert.equal(await ended, 0);
  assert.equal(existsSync(where.serving), false);
});

test('jacklings record without a recorder serves the home with one of its own while it runs: found like any other', { skip: process.platform === 'win32' && 'a script' }, async () => {
  const where = freshHome(), project = realpathSync(folderOf({ 'package.json': '{}', 'stages/meadow/stage.ts': MEADOW }));
  writeFileSync(join(project, 'long.json'), JSON.stringify({ stage: 'meadow' }));
  // An AI that offers no model when asked for them, and that thinks as long as it is let when it plays.
  const placed = join(where.ais, 'tools', 'bin');
  mkdirSync(placed, { recursive: true });
  writeFileSync(join(placed, 'claude'), `#!/usr/bin/env node\nif (process.argv.includes('--system-prompt')) process.stdin.resume();\nelse console.log('{"type":"control_response"}');\n`, { mode: 0o755 });
  const { child, said: told, ended } = jacklings(where.folder, ['record', 'long.json', '--model', 'claude/x'], project);
  await until(() => told().includes('The stage starts'), 'the scene runs');
  assert.equal((await running(where))?.pid, child.pid);
  const second = jacklings(where.folder, ['serve', '--port', '0']);
  assert.equal(await second.ended, 1);
  assert.match(second.said(), new RegExp(`^A recorder serves .* already \\(process ${child.pid}, `));
  child.kill('SIGTERM');
  await ended;
  assert.equal(existsSync(where.serving), false);
});

test('the home\'s token is kept if the recorder made it, else made anew, and is readable only by its owner at every start', async () => {
  const where = freshHome(), made = 'a'.repeat(43);
  for (const [kept, stays] of [[made, true], ['', false], ['short', false], [`${'a'.repeat(42)}!`, false]] as const) {
    writeFileSync(where.token, `${kept}\n`);
    chmodSync(where.token, 0o644);
    const other = await serve(await opened(where), 0);
    other.stop('Seen.');
    const token = readFileSync(where.token, 'utf8').trim();
    assert.equal(statSync(where.token).mode & 0o777, 0o600);
    assert.match(token, /^[\w-]{43}$/);
    assert.equal(token === kept, stays);
  }
});

test('an empty token is no token', async () => {
  for (const authorization of ['Bearer ', 'Bearer', '']) {
    const answer = await fetch(`http://127.0.0.1:${serving.port}/api/scenes`, { headers: { authorization } });
    assert.equal(answer.status, 401);
  }
});
