// The packages are staged and approved each after those it needs; one that is there or staged already is passed over, and nothing
// is approved unless npm holds just what is built here. npm is the real one, its registry one of our own.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { lostLinks, PACKAGES } from '../packages.ts';
import { approve, inOrder, isHeld, isThere, stage, type Packed } from '../publish.ts';

test('every package comes after those of ours it needs; a circle is refused', () => {
  const names = inOrder([...PACKAGES].reverse()).map(({ about }) => about.name);
  assert.deepEqual([...names].sort(), PACKAGES.map(({ about }) => about.name).sort());
  for (const { about } of PACKAGES)
    for (const needed of Object.keys({ ...about.dependencies, ...about.peerDependencies })) assert.ok(names.indexOf(needed) < names.indexOf(about.name), `${about.name} after ${needed}`);
  assert.throws(() => inOrder([{ about: { name: 'a', dependencies: { b: '*' } } }, { about: { name: 'b', dependencies: { a: '*' } } }]), /in a circle: a, b/);
});

test('every link of a package\'s README leads somewhere on npm too', () => {
  for (const one of PACKAGES) assert.deepEqual(lostLinks(one), [], one.about.name);
});

test('a version is there only if the registry has that very one; a registry that does not answer is said', async t => {
  const server = createServer((request, response) => {
    const status = request.url === '/@jacklings%2fstage' ? 200 : request.url === '/broken' ? 500 : 404;
    response.writeHead(status).end(JSON.stringify({ versions: { '0.2.0': {} } }));
  });
  t.after(() => server.close());
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const registry = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  assert.deepEqual([await isThere(registry, '@jacklings/stage', '0.2.0'), await isThere(registry, '@jacklings/stage', '0.2.1'), await isThere(registry, 'none', '0.2.0')], [true, false, false]);
  await assert.rejects(isThere(registry, 'broken', '0.2.0'), /answered 500 for broken/);
});

interface Held { id: string; packageName: string; version: string; tag: string; createdAt: string; actor: string; tarball: Buffer }

/** A registry that stages, and that npm is logged in to. */
async function staging(t: TestContext): Promise<{ registry: string; held: Held[]; approved: string[]; packed(name: string, code: string): Packed }> {
  const held: Held[] = [], approved: string[] = [];
  const server = createServer(async (request, response) => {
    const answer = (status: number, body: object | Buffer) => response.writeHead(status).end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    const { pathname } = new URL(request.url!, 'http://localhost');
    const body = Buffer.concat(await request.toArray()).toString();
    const [, id, what] = /^\/-\/stage\/([^/]+)\/(tarball|approve)$/.exec(pathname) ?? [];
    const one = held.find(one => one.id === id);
    if (request.method === 'POST' && pathname.startsWith('/-/stage/package/')) {
      const { name, versions, _attachments } = JSON.parse(body) as { name: string; versions: object; _attachments: Record<string, { data: string }> };
      const version = Object.keys(versions)[0]!;
      if (held.some(one => one.packageName === name && one.version === version)) return answer(409, { error: `Cannot publish over previously staged version "${version}".` });
      held.push({ id: randomUUID(), packageName: name, version, tag: 'latest', createdAt: '2027-01-01', actor: 'someone', tarball: Buffer.from(Object.values(_attachments)[0]!.data, 'base64') });
      return answer(201, { stageId: held.at(-1)!.id });
    }
    if (pathname === '/-/stage') return answer(200, { items: held.map(({ tarball, ...one }) => one), total: held.length });
    if (one && what === 'tarball') return answer(200, one.tarball);
    if (one && what === 'approve') {
      approved.push(one.packageName);
      return answer(201, {});
    }
    answer(404, { error: 'Not found' });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}/`, at = mkdtempSync(join(tmpdir(), 'staging-')), before = process.env.NPM_CONFIG_USERCONFIG;
  writeFileSync(join(at, 'npmrc'), `//${host}:_authToken=none\n`);
  process.env.NPM_CONFIG_USERCONFIG = join(at, 'npmrc');
  t.after(() => {
    server.close();
    if (before === undefined) delete process.env.NPM_CONFIG_USERCONFIG;
    else process.env.NPM_CONFIG_USERCONFIG = before;
    rmSync(at, { recursive: true, force: true });
  });
  return {
    registry: `http://${host}`, held, approved,
    packed(name, code) {
      const folder = join(at, randomUUID()), about = { name, version: '1.0.0' };
      mkdirSync(folder);
      writeFileSync(join(folder, 'package.json'), JSON.stringify(about));
      writeFileSync(join(folder, 'index.js'), code);
      return { about, file: join(folder, execFileSync('npm', ['pack', '--silent'], { cwd: folder, encoding: 'utf8' }).trim()) };
    },
  };
}

test('what is staged before is passed over, and what is staged is approved in order', async t => {
  const { registry, held, approved, packed } = await staging(t);
  const first = packed('first', '1;'), second = packed('second', '2;');
  await stage([second], registry);
  await stage([first, second], registry);
  assert.deepEqual(held.map(one => one.packageName), ['second', 'first']);
  await approve([first, second], registry);
  assert.deepEqual(approved, ['first', 'second']);
});

test('nothing is approved where one is not staged, or is not what is built here', async t => {
  const { registry, approved, packed } = await staging(t);
  const first = packed('first', '1;');
  await stage([first, packed('second', '2;')], registry);
  await assert.rejects(approve([first, packed('second', 'other;')], registry), /Nothing was approved:\nsecond 1\.0\.0 is not what is built here/);
  await assert.rejects(approve([first, packed('third', '3;')], registry), /Nothing was approved:\nthird 1\.0\.0 is not staged/);
  assert.deepEqual(approved, []);
});

test('only npm holding that very version counts as staged before', () => {
  const refused = (code: string, summary: string) => JSON.stringify({ error: { code, summary } });
  const held = refused('E409', '409 Conflict - Cannot publish over previously staged version "1.0.0".');
  assert.equal(isHeld(held, '1.0.0'), true);
  for (const other of [refused('E409', '409 Conflict - Failed to save packument.'), refused('E403', '403 Forbidden'), '']) assert.equal(isHeld(other, '1.0.0'), false);
  assert.equal(isHeld(held, '1.0.1'), false);
});
