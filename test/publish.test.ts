// The packages are published each after those it needs, and one whose version is there already is passed over.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { lostLinks, PACKAGES } from '../packages.ts';
import { inOrder, isThere } from '../publish.ts';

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
