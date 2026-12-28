// Node.js of this computer: found on the PATH, new enough or not, and the official installer, checked, opened.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { enough, LEAST_NODE, nodeOf, npm, type NodeWorld } from '../src/node.ts';
import about from '../package.json' with { type: 'json' };

const posix = { skip: process.platform === 'win32' && 'a shell script' };

/** The PATH, with only a node that says this version, or none. */
function onPath(nodeSays: string | null): void {
  const folder = mkdtempSync(join(tmpdir(), 'fake-'));
  if (nodeSays) writeFileSync(join(folder, 'node'), `#!/bin/sh\necho ${nodeSays}\n`, { mode: 0o755 });
  process.env.PATH = folder;
}

test('the oldest Node.js that builds is what the engine\'s package.json asks for', () => {
  assert.equal(`>=${LEAST_NODE}`, about.engines.node);
  assert.equal(enough('v24.0.0', '24'), true);
  assert.equal(enough('v25.1.0', '24.2'), true);
  assert.equal(enough('v24.1.9', '24.2'), false);
  assert.equal(enough('v23.11.0', '24'), false);
  assert.equal(enough('vX.1.0', '24'), false);
  assert.equal(enough('', '24'), false);
});

test('every package of the SDK asks for the same Node.js', () => {
  const root = join(import.meta.dirname, '..', '..'), { workspaces } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { workspaces: string[] };
  const asked = workspaces.map(folder => [folder, (JSON.parse(readFileSync(join(root, folder, 'package.json'), 'utf8')) as { engines?: { node?: string } }).engines?.node]);
  assert.deepEqual(asked.filter(([, node]) => node !== about.engines.node), [['docs', undefined]]);
});

test('node is found on the PATH, and said to be enough or not', posix, async t => {
  const path = process.env.PATH;
  t.after(() => { process.env.PATH = path; });
  onPath('v99.1.0');
  assert.deepEqual(await nodeOf({ platform: 'darwin' }).state(), { there: true, version: 'v99.1.0', enough: true, least: LEAST_NODE, installs: true, site: 'https://nodejs.org' });
  onPath('v1.2.3');
  assert.equal((await nodeOf().state()).enough, false);
  onPath(null);
  assert.deepEqual(await nodeOf({ platform: 'linux' }).state(), { there: false, enough: false, least: LEAST_NODE, installs: false, site: 'https://nodejs.org' });
});

test('npm is run without its notice of a newer npm', posix, async t => {
  const path = process.env.PATH, folder = mkdtempSync(join(tmpdir(), 'fake-'));
  t.after(() => { process.env.PATH = path; });
  writeFileSync(join(folder, 'npm'), '#!/bin/sh\necho "notifier: $npm_config_update_notifier"\n', { mode: 0o755 });
  process.env.PATH = folder;
  const said: string[] = [];
  await npm(folder, ['install'], { said: line => said.push(line), env: { npm_config_update_notifier: 'true' } });
  assert.deepEqual(said, ['notifier: false']);
});

/** An npm that starts a program of its own, which starts another, deaf to being asked to end; both say who they are. */
const NPM_WITH_CHILDREN = `#!/bin/sh
sh -c 'trap "" TERM HUP INT; echo $$ > child; sleep 60 & echo $! > grandchild; wait' &
while [ ! -s grandchild ]; do sleep 0.05; done
echo $$ > npm
echo started
wait
`;

async function alive(folder: string, names = ['npm', 'child', 'grandchild']): Promise<string[]> {
  const still = () => names.filter(name => { try { process.kill(Number(readFileSync(join(folder, name), 'utf8')), 0); return true; } catch { return false; } });
  for (let tries = 0; tries < 60 && still().length; tries++) await sleep(50);
  return still();
}

test('npm stopped ends with all it started, and says it was stopped', posix, async t => {
  const path = process.env.PATH, folder = mkdtempSync(join(tmpdir(), 'fake-')), stopping = new AbortController();
  t.after(() => { process.env.PATH = path; });
  writeFileSync(join(folder, 'npm'), NPM_WITH_CHILDREN, { mode: 0o755 });
  process.env.PATH = `${folder}:${path}`;
  await assert.rejects(npm(folder, ['install'], { said: line => { if (line === 'started') stopping.abort(); }, signal: stopping.signal }), /^Error: npm was stopped\.$/);
  assert.deepEqual(await alive(folder), []);
  await assert.rejects(npm(folder, ['install'], { signal: stopping.signal }), /npm was stopped/);
});

test('whoever runs npm killed, npm and all it started end too', posix, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'fake-'));
  writeFileSync(join(folder, 'npm'), NPM_WITH_CHILDREN, { mode: 0o755 });
  const code = `import { npm } from ${JSON.stringify(new URL('../src/node.ts', import.meta.url).href)}; await npm(${JSON.stringify(folder)}, ['install'], { said: console.log });`;
  const runner = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, PATH: `${folder}:${process.env.PATH}` }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(said => runner.stdout.once('data', said));
  runner.kill('SIGKILL');
  assert.deepEqual(await alive(folder), []);
});

const INSTALLER = Buffer.from('the installer');
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** nodejs.org as it answers, with an older LTS after the newest; `asked`: what was fetched, and how. */
function dist(file: string, { sum = sha256(INSTALLER), newest = 'v98.2.0' } = {}) {
  const asked: { url: string; redirect?: string; signal: boolean }[] = [];
  const answers: Record<string, string | Uint8Array<ArrayBuffer>> = {
    'https://nodejs.org/dist/index.json': JSON.stringify([{ version: 'v99.1.0', lts: false }, { version: newest, lts: 'Zinc' }, { version: 'v96.0.0', lts: 'Yew' }]),
    [`https://nodejs.org/dist/${newest}/SHASUMS256.txt`]: `${sha256(Buffer.from('other'))}  node-${newest}.tar.gz\n${sum}  ${file}\n`,
    [`https://nodejs.org/dist/${newest}/${file}`]: new Uint8Array(INSTALLER),
  };
  const fetch: NodeWorld['fetch'] = async (url, init) => {
    asked.push({ url: String(url), redirect: init?.redirect, signal: init?.signal instanceof AbortSignal });
    const body = answers[String(url)];
    return body ? new Response(body) : new Response('', { status: 404 });
  };
  return { asked, fetch };
}

/** Runs nothing: what would run, and the file it was given as it was then, with what is beside it. */
function runs() {
  const ran: string[][] = [], seen: { bytes: Buffer; beside: string[] }[] = [];
  const run: NodeWorld['run'] = async argv => {
    ran.push(argv);
    seen.push({ bytes: readFileSync(argv.at(-1)!), beside: readdirSync(dirname(argv.at(-1)!)) });
    return 0;
  };
  return { ran, seen, run };
}

test('on a Mac, the newest LTS installer is fetched, checked, marked for Gatekeeper, run until it closes, and removed', async () => {
  const left = mkdtempSync(join(tmpdir(), 'jacklings-node-'));
  const { asked, fetch } = dist('node-v98.2.0.pkg'), { ran, seen, run } = runs();
  await nodeOf({ fetch, run, platform: 'darwin', arch: 'arm64' }).install();
  const file = ran[0]!.at(-1)!;
  assert.equal(basename(file), 'node-v98.2.0.pkg');
  assert.deepEqual(ran.map(argv => argv.slice(0, -1)), [['/usr/bin/xattr', '-w', 'com.apple.quarantine', ran[0]![3]!], ['/usr/bin/open', '-W']]);
  assert.match(ran[0]![3]!, /^0081;[0-9a-f]+;Jacklings;$/);
  assert.equal(ran[1]!.at(-1), file);
  assert.deepEqual(seen[1]!.bytes, INSTALLER);
  assert.equal(existsSync(dirname(file)), false, 'its folder is removed once it closed');
  assert.equal(existsSync(left), false, 'and one left from before');
  assert.ok(asked.every(one => one.redirect === 'error' && one.signal), 'nothing is fetched from elsewhere, nor without end');
});

test('on Windows, the installer is marked as from the internet and run with msiexec', async t => {
  const root = process.env.SystemRoot;
  t.after(() => { process.env.SystemRoot = root; });
  process.env.SystemRoot = join(tmpdir(), 'Windows');
  const { fetch } = dist('node-v98.2.0-arm64.msi'), { ran, seen, run } = runs();
  await nodeOf({ fetch, run, platform: 'win32', arch: 'arm64' }).install();
  const file = ran[0]!.at(-1)!;
  assert.deepEqual(ran, [[join(tmpdir(), 'Windows', 'System32', 'msiexec.exe'), '/i', file]]);
  assert.deepEqual(seen[0]!.bytes, INSTALLER);
  assert.ok(seen[0]!.beside.includes('node-v98.2.0-arm64.msi:Zone.Identifier') || process.platform === 'win32');
});

test('asked again while one runs, the same install answers', async () => {
  const { asked, fetch } = dist('node-v98.2.0.pkg'), { ran, run } = runs(), node = nodeOf({ fetch, run, platform: 'darwin' });
  const [one, other] = [node.install(), node.install()];
  assert.equal(one, other);
  await one;
  assert.equal(asked.filter(ask => ask.url.endsWith('index.json')).length, 1);
  assert.equal(ran.length, 2);
});

test('an installer that is not what its sum says is not run, and not kept', async () => {
  const { fetch } = dist('node-v98.2.0.pkg', { sum: sha256(Buffer.from('something else')) }), { ran, run } = runs();
  await assert.rejects(nodeOf({ fetch, run, platform: 'darwin' }).install(), /not what it should be/);
  assert.deepEqual(ran, []);
  assert.deepEqual(readdirSync(tmpdir()).filter(name => name.startsWith('jacklings-node-')), []);
});

test('no LTS of a version\'s form, no installer for this computer, none fetched, or no installing here, is said so', async () => {
  const { run } = runs();
  await assert.rejects(nodeOf({ fetch: dist('node-v98.2.0.pkg', { newest: '../v98' }).fetch, run, platform: 'darwin' }).install(), /names no LTS release/);
  await assert.rejects(nodeOf({ fetch: dist('node-v98.2.0.pkg').fetch, run, platform: 'win32', arch: 'x64' }).install(), /no installer for this computer \(node-v98.2.0-x64.msi\)/);
  await assert.rejects(nodeOf({ fetch: async () => new Response('', { status: 503 }), run, platform: 'darwin' }).install(), /index.json could not be fetched \(503\)/);
  const { asked, fetch } = dist('node-v98.2.0.pkg');
  await assert.rejects(nodeOf({ fetch, run, platform: 'linux' }).install(), /does not install Node.js on this computer: get it from https:\/\/nodejs.org/);
  assert.deepEqual(asked, []);
});
