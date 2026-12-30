// A project installed: the JackPacks it names from the platform, of any scope, and every other package from npm, also one that shares
// their scope, as the SDK's do; served as npm's registry of those scopes while it installs, read only, to npm alone.
// npm's own registry and the platform are small ones of these tests.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { behindIn, installProject, usesOf } from '../src/jackpacks.ts';
import { isInstalled } from '../src/parts.ts';
import { sdkHere } from '../src/checkout.ts';
import { servedRegistry } from '../src/registry.ts';
import { Library, type Change } from '../src/library.ts';
import { asker, folderOf, freshHome, jacklings, NO_PLATFORM, until } from './help.ts';

/** The JackPacks on the platform and the packages on npm: by name, each version's file. */
const onPlatform = new Map<string, Map<number, Buffer>>(), onNpm = new Map<string, Map<string, { about: object; file: Buffer }>>();
/** What was asked of each. */
const asked = { platform: [] as string[], npm: [] as string[] };
let servers: Server[] = [], platform = '', npm = '';

const listening = async (server: Server): Promise<string> => {
  servers.push(server);
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  return `http://localhost:${(server.address() as AddressInfo).port}`;
};

before(async () => {
  platform = await listening(createServer((request, response) => {
    asked.platform.push(request.url!);
    const [, name, version, file] = /^\/api\/jackpacks\/(@[\w-]+\/[\w-]+)(?:\/(\d+)\/(file))?$/.exec(request.url ?? '') ?? [], versions = onPlatform.get(name ?? '');
    if (versions && file && versions.has(Number(version))) return response.writeHead(200).end(versions.get(Number(version)));
    if (versions && !file) return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ version: Math.max(...versions.keys()), versions: [...versions.keys()].sort((one, other) => other - one).map(one => ({ version: one })) }));
    response.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Not here."}');
  }));
  npm = await listening(createServer((request, response) => {
    const path = decodeURIComponent(request.url!), [, name = '', version] = /^\/((?:@[^/]+\/)?[^/]+)(?:\/-\/(.+)\.tgz)?$/.exec(path) ?? [], versions = onNpm.get(name);
    asked.npm.push(path);
    if (versions && version) return response.writeHead(200).end(versions.get(version)!.file);
    if (!versions) return response.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Not found"}');
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ name, 'dist-tags': { latest: [...versions.keys()].at(-1) },
      versions: Object.fromEntries([...versions].map(([one, { about, file }]) => [one, { ...about, dist: { tarball: `${npm}/${name}/-/${one}.tgz`, integrity: `sha512-${createHash('sha512').update(file).digest('base64')}` } }])) }));
  }));
  process.env.npm_config_registry = `${npm}/`;
  process.env.npm_config_update_notifier = 'false';
});
after(() => {
  for (const server of servers) server.close();
  delete process.env.npm_config_registry;
  delete process.env.npm_config_update_notifier;
  delete process.env.npm_config_cache;
  process.env.JACKLINGS_PLATFORM = NO_PLATFORM;
});
beforeEach(() => {
  process.env.npm_config_cache = mkdtempSync(join(tmpdir(), 'npm-cache-'));
  process.env.JACKLINGS_PLATFORM = platform;
  onPlatform.clear();
  onNpm.clear();
  asked.platform = [];
  asked.npm = [];
  toNpm('@jacklings/tiny', '0.2.0');
});

/** A package's file, packed by npm, whose index.js says its name and version. */
function packed(about: { name: string; version: string; [key: string]: unknown }): Buffer {
  const folder = folderOf({ 'package.json': JSON.stringify({ main: 'index.js', ...about }), 'index.js': `export default '${about.name} ${about.version}';\n` });
  return readFileSync(join(folder, execFileSync('npm', ['pack', '--silent'], { cwd: folder, encoding: 'utf8' }).trim()));
}

/** A JackPack's file, as the packer makes it. */
function jackpacked(about: { name: string; version: string; jacklings?: object; [key: string]: unknown }): Buffer {
  const folder = folderOf({ 'dist/index.js': `export default '${about.name} ${about.version}';\n`,
    'package.json': JSON.stringify({ description: 'It is.', exports: './dist/index.js', ...about, jacklings: { traits: [{ kind: 'thing', name: 'it', about: 'It.' }], ...about.jacklings } }) });
  return readFileSync(join(folder, execFileSync('npm', ['pack', '--silent'], { cwd: folder, encoding: 'utf8' }).trim()));
}

function toNpm(name: string, version: string, more: object = {}): void {
  const about = { name, version, ...more };
  onNpm.set(name, (onNpm.get(name) ?? new Map()).set(version, { about, file: packed(about) }));
}

/** To the platform; under a name of this test's own, as a version there never changes. */
function toPlatform(name: string, version: number, more: object = {}): void {
  onPlatform.set(name, (onPlatform.get(name) ?? new Map()).set(version, jackpacked({ name, version: `${version}.0.0`, ...more })));
}

/** A project that names these JackPacks. */
const projectWanting = (dependencies: Record<string, string>, jackpacks: string[] = Object.keys(dependencies).filter(name => name.startsWith('@mia/'))): string =>
  folderOf({ 'package.json': JSON.stringify({ name: 'mine', private: true, jacklings: { jackpacks }, dependencies }) });
/** The project installed with this JackPack added, by its name or its file. */
const addedTo = (add: string | Blob, project: string) => installProject(project, {}, { add });
const namedBy = (project: string): unknown => (JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')) as { jacklings?: { jackpacks?: unknown } }).jacklings?.jackpacks;
const installed = (project: string, name: string): string => ['index.js', 'dist/index.js'].map(file => join(project, 'node_modules', name, file)).filter(file => existsSync(file)).map(file => readFileSync(file, 'utf8'))[0]!.slice("export default '".length, -3);

test('JackPacks come from the platform and the SDK from npm, in one scope too, each with what it needs; nothing else is written', async () => {
  toNpm('@jacklings/base', '0.2.0');
  toNpm('@jacklings/tiny', '0.2.1', { dependencies: { '@jacklings/base': '^0.2.0' } });
  toPlatform('@jacklings/reeds', 3, { dependencies: { '@jacklings/tiny': '^0.2.0' } });
  toPlatform('@mia/pond', 1, { dependencies: { '@jacklings/tiny': '^0.2.0', '@jacklings/reeds': '*' } });
  const project = projectWanting({ '@mia/pond': '*', '@jacklings/tiny': '^0.2.0' }, ['@mia/pond', '@jacklings/reeds']), manifest = readFileSync(join(project, 'package.json'), 'utf8');
  await installProject(project);
  assert.deepEqual(['@mia/pond', '@jacklings/reeds', '@jacklings/tiny', '@jacklings/base'].map(name => installed(project, name)), ['@mia/pond 1.0.0', '@jacklings/reeds 3.0.0', '@jacklings/tiny 0.2.1', '@jacklings/base 0.2.0']);
  assert.ok(isInstalled(project));
  assert.ok(!asked.npm.some(path => /pond|reeds/.test(path)), 'npm is never asked for a JackPack');
  assert.ok(!asked.platform.some(path => /base|tiny/.test(path)), 'nor the platform for another package');
  assert.deepEqual([readdirSync(project).sort(), readFileSync(join(project, 'package.json'), 'utf8')], [['node_modules', 'package.json'], manifest], 'no package-lock.json, no .npmrc, package.json as it was');
});

test('a version of a JackPack is fetched once; a JackPack asked for by its number stays there', async () => {
  toPlatform('@mia/oaks', 1);
  toPlatform('@mia/oaks', 2);
  const any = projectWanting({ '@mia/oaks': '*' }), pinned = projectWanting({ '@mia/oaks': '^1.0.0' });
  await installProject(any);
  await installProject(pinned);
  assert.deepEqual([installed(any, '@mia/oaks'), installed(pinned, '@mia/oaks')], ['@mia/oaks 2.0.0', '@mia/oaks 1.0.0']);
  assert.deepEqual(asked.platform.filter(path => path.endsWith('/file')).sort(), ['/api/jackpacks/@mia/oaks/1/file', '/api/jackpacks/@mia/oaks/2/file']);
});

test('a package that is not there, or not in the version asked for, is said first', async () => {
  const said = 'is not on npm in the version asked for. If it is a JackPack:  npx jacklings add ';
  await assert.rejects(installProject(projectWanting({ '@jacklings/none': '^0.2.0' })), (error: Error) => error.message.startsWith(`@jacklings/none ${said}`) && /E404/.test(error.message));
  await assert.rejects(installProject(projectWanting({ '@jacklings/tiny': '^0.3.0' })), (error: Error) => error.message.startsWith(`@jacklings/tiny ${said}`) && /ETARGET/.test(error.message));
  toPlatform('@mia/elms', 1);
  await assert.rejects(installProject(projectWanting({ '@mia/elms': '^2.0.0' })), (error: Error) => error.message.startsWith(`@mia/elms is not among the JackPacks on ${platform} in the version asked for.\n`));
  toNpm('@mia/oxlips', '1.0.0');
  await assert.rejects(installProject(projectWanting({ '@mia/oxlips': '*' })), /^Error: @mia\/oxlips is not among the JackPacks/, 'npm is not asked for one the platform lacks');
});

test('a version that cannot be read, as an older packer made it, keeps no other from being installed; where only such would do, it is said what to do', async () => {
  toPlatform('@mia/larches', 1, { files: ['dist'] });
  toPlatform('@mia/larches', 2);
  const any = projectWanting({ '@mia/larches': '*' });
  await installProject(any);
  assert.equal(installed(any, '@mia/larches'), '@mia/larches 2.0.0');
  assert.equal(await behindIn(any), false);
  toPlatform('@mia/yews', 1, { files: ['dist'] });
  for (const [name, wanted] of [['@mia/larches', '^1.0.0'], ['@mia/yews', '*']] as const) {
    await assert.rejects(installProject(projectWanting({ [name]: wanted })), (error: Error) => {
      const [said, why] = error.message.split('\n');
      assert.equal(said, `${name} cannot be installed in the version asked for: its author has to publish it again. To go on without it, take it out of your package.json.`);
      assert.equal(why, `${name} v1: This JackPack is not as \`jacklings pack\` makes one: its package.json says "files". Its author packs it again.`);
      return true;
    });
  }
});

test('where the platform cannot be asked, npm is not asked in its place for what may be a JackPack', async () => {
  process.env.JACKLINGS_PLATFORM = NO_PLATFORM;
  toNpm('@mia/pines', '9.0.0');
  await assert.rejects(installProject(projectWanting({ '@mia/pines': '*' })), { message: `The platform at ${NO_PLATFORM} cannot be reached.` });
  assert.deepEqual(asked.npm, []);
  toNpm('plain', '1.0.0');
  const project = projectWanting({ plain: '^1.0.0' });
  await installProject(project);
  assert.equal(installed(project, 'plain'), 'plain 1.0.0', 'one that needs no scope needs no platform');
});

test('the registry answers only a GET of this computer with its token: a JackPack by its name, its file by its hash, and the rest of its scope at npm', async () => {
  toPlatform('@mia/firs', 1, { dependencies: { '@jacklings/tiny': '^0.2.0' } });
  const bytes = onPlatform.get('@mia/firs')!.get(1)!;
  const registry = await servedRegistry('https://npm.example/', { address: platform }, ['@mia/firs']);
  try {
    const url = new URL(registry.args[0]!.split('=')[1]!), port = Number(url.port), token = Object.values(registry.env)[0]!;
    assert.deepEqual([registry.args, Object.keys(registry.env)], [[`--@mia:registry=http://127.0.0.1:${port}/`], [`npm_config_//127.0.0.1:${port}/:_authToken`]], 'only the scopes of the JackPacks named');
    const { ask, json } = asker(() => ({ port, token }));
    const hash = createHash('sha512').update(bytes).digest(), tarball = `http://127.0.0.1:${port}/-/${hash.toString('hex')}.tgz`;
    const { status, body } = await json('/@mia%2ffirs');
    assert.deepEqual([status, body], [200, { name: '@mia/firs', versions: { '1.0.0': { name: '@mia/firs', version: '1.0.0', dependencies: { '@jacklings/tiny': '^0.2.0' }, dist: { tarball, integrity: `sha512-${hash.toString('base64')}` } } } }], 'of its package.json only what npm needs');
    const got = await ask(new URL(tarball).pathname);
    assert.deepEqual([got.status, got.headers['cache-control'], got.data.equals(bytes)], [200, 'no-store', true]);
    for (const path of ['/@mia%2fother', '/@mia/other/-/other-1.0.0.tgz']) {
      const sent = await ask(path);
      assert.deepEqual([sent.status, sent.headers.location], [302, `https://npm.example${path}`]);
    }
    assert.equal((await ask('/@mia%2ffirs', { auth: '' })).status, 401);
    assert.equal((await ask('/@mia%2ffirs', { auth: 'Bearer wrong' })).status, 401);
    assert.equal((await ask('/@mia%2ffirs', { host: `evil.example:${port}` })).status, 403);
    assert.equal((await ask('/@mia%2ffirs', { method: 'POST' })).status, 405);
    for (const path of ['/%E0%A4%A', `/-/${'0'.repeat(128)}.tgz`, '/@none%2fsuch', '/other']) assert.equal((await ask(path)).status, 404, path);
  } finally {
    registry.close();
  }
});

test('an installed project is behind once what it asks for has a newer version, on the platform or on npm, and installing it brings that', async () => {
  toPlatform('@mia/limes', 9);
  const project = projectWanting({ '@mia/limes': '*', '@jacklings/tiny': '^0.2.0' }), pinned = projectWanting({ '@mia/limes': '^9.0.0', '@jacklings/tiny': '0.2.0' });
  await installProject(project);
  await installProject(pinned);
  assert.deepEqual([await behindIn(project), await behindIn(pinned)], [false, false]);
  toPlatform('@mia/limes', 10);
  assert.deepEqual([await behindIn(project), await behindIn(pinned)], [true, false], 'by its number, 10 after 9');
  await installProject(project);
  assert.deepEqual([installed(project, '@mia/limes'), await behindIn(project)], ['@mia/limes 10.0.0', false]);
  toNpm('@jacklings/tiny', '0.2.1');
  toNpm('@jacklings/tiny', '0.3.0');
  process.env.npm_config_cache = mkdtempSync(join(tmpdir(), 'npm-cache-'));
  assert.deepEqual([await behindIn(project), await behindIn(pinned)], [true, false]);
  await installProject(project);
  assert.deepEqual([installed(project, '@jacklings/tiny'), await behindIn(project)], ['@jacklings/tiny 0.2.1', false], 'the newest its package.json asks for');
});

/** A checkout with one package, `@jacklings/tiny`, which its packages.ts packs. */
function checkoutOf(source: string): string {
  const checkout = folderOf({
    'package.json': JSON.stringify({ type: 'module', workspaces: ['tiny'] }),
    'packages.ts': readFileSync(join(import.meta.dirname, '..', '..', 'packages.ts'), 'utf8'),
    'tiny/package.json': JSON.stringify({ name: '@jacklings/tiny', version: '0.2.0', type: 'module', exports: { '.': './src/index.ts' }, scripts: { check: 'tsc' } }),
    'tiny/tsconfig.json': '{ "compilerOptions": { "module": "nodenext", "target": "esnext", "types": [] } }',
    'tiny/README.md': '# Tiny\n', 'tiny/src/index.ts': source,
  });
  symlinkSync(join(import.meta.dirname, '..', '..', 'node_modules'), join(checkout, 'node_modules'));
  return checkout;
}

test('a project on one line of the SDK keeps the newest JackPacks made for that line, and gets the later ones once it asks for theirs', async () => {
  toNpm('@jacklings/tiny', '0.3.0');
  const needing = (range: string) => ({ peerDependencies: { '@jacklings/tiny': range } });
  toPlatform('@mia/sorrels', 1, needing('^0.2.0'));
  toPlatform('@mia/sorrels', 2, needing('^0.2.0'));
  toPlatform('@mia/sorrels', 3, needing('^0.3.0'));
  const project = projectWanting({ '@mia/sorrels': '*', '@jacklings/tiny': '^0.2.0' });
  await installProject(project);
  assert.deepEqual([installed(project, '@mia/sorrels'), installed(project, '@jacklings/tiny'), await behindIn(project)], ['@mia/sorrels 2.0.0', '@jacklings/tiny 0.2.0', false]);
  writeFileSync(join(project, 'package.json'), readFileSync(join(project, 'package.json'), 'utf8').replace('^0.2.0', '^0.3.0'));
  assert.equal(await behindIn(project), true);
  await installProject(project);
  assert.deepEqual([installed(project, '@mia/sorrels'), installed(project, '@jacklings/tiny')], ['@mia/sorrels 3.0.0', '@jacklings/tiny 0.3.0']);
  toPlatform('@mia/teasels', 1, needing('^0.4.0'));
  await assert.rejects(installProject(projectWanting({ '@mia/teasels': '*', '@jacklings/tiny': '^0.3.0' })), /ERESOLVE/, 'where none goes with it, npm says why');
});

test('in development a project gets the SDK of the checkout in the line it asks for, whatever line that is at', async () => {
  const checkout = checkoutOf('export default 1;\n'), about = join(checkout, 'tiny', 'package.json');
  writeFileSync(about, readFileSync(about, 'utf8').replace('"0.2.0"', '"0.3.0"'));
  process.env.JACKLINGS_SDK = checkout;
  try {
    for (const line of ['0.2', '0.3', '1.4']) {
      const project = projectWanting({ '@jacklings/tiny': `^${line}.0` });
      await installProject(project);
      const { version, checkout: made } = JSON.parse(readFileSync(join(project, 'node_modules', '@jacklings', 'tiny', 'package.json'), 'utf8')) as { version: string; checkout?: true };
      assert.deepEqual([version.replace(/\.\d+$/, ''), made, await behindIn(project)], [line, true, false]);
    }
  } finally {
    delete process.env.JACKLINGS_SDK;
  }
});

test('in development a project gets the SDK of the checkout as it is, and is behind once that is saved; with the live platform it never does', async () => {
  const checkout = checkoutOf('export default 1;\n'), source = join(checkout, 'tiny', 'src', 'index.ts');
  toPlatform('@mia/plums', 1, { peerDependencies: { '@jacklings/tiny': '^0.2.0' } });
  const project = projectWanting({ '@mia/plums': '*', '@jacklings/tiny': '^0.2.0' }), manifest = readFileSync(join(project, 'package.json'), 'utf8');
  const tiny = () => JSON.parse(readFileSync(join(project, 'node_modules', '@jacklings', 'tiny', 'package.json'), 'utf8')) as { version: string; checkout?: true };
  await installProject(project);
  assert.deepEqual([tiny().version, tiny().checkout], ['0.2.0', undefined]);
  process.env.JACKLINGS_SDK = checkout;
  try {
    assert.equal(await behindIn(project), true, 'npm\'s is older');
    await installProject(project);
    const first = tiny();
    assert.deepEqual([first.checkout, readFileSync(join(project, 'node_modules', '@jacklings', 'tiny', 'dist', 'index.js'), 'utf8'), await behindIn(project)], [true, 'export default 1;\n', false]);
    writeFileSync(source, 'export default 2;\n');
    const later = Date.now() / 1000 + 5;
    utimesSync(source, later, later);
    assert.equal(await behindIn(project), true, 'the SDK was saved');
    await installProject(project);
    assert.deepEqual([tiny().version > first.version, readFileSync(join(project, 'node_modules', '@jacklings', 'tiny', 'dist', 'index.js'), 'utf8')], [true, 'export default 2;\n']);
    assert.deepEqual([readFileSync(join(project, 'package.json'), 'utf8'), readdirSync(project).sort()], [manifest, ['node_modules', 'package.json']], 'nothing of it is written into the project');
    process.env.JACKLINGS_PLATFORM = 'https://jacklings.ai';
    assert.deepEqual(await sdkHere(), []);
  } finally {
    delete process.env.JACKLINGS_SDK;
    process.env.JACKLINGS_PLATFORM = platform;
  }
  await installProject(project);
  assert.deepEqual([tiny().version, tiny().checkout], ['0.2.0', undefined], 'and npm\'s again without it');
});

test('a JackPack is added by its name, in the place of a file of it, and `jacklings add` installs it; one not on the platform, or no name, is refused', async () => {
  const about = { jacklings: { traits: [{ kind: 'thing', name: 'birch', about: 'A birch.' }] }, description: 'Birches.' };
  toPlatform('@mia/birches', 1, about);
  toPlatform('@mia/birches', 2, about);
  const project = realpathSync(projectWanting({ '@jacklings/tiny': '^0.2.0' })), wants = () => (JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')) as { dependencies: Record<string, string> }).dependencies;
  await assert.rejects(addedTo('@mia/none', project), { message: `There is no JackPack @mia/none on ${platform}.` });
  await assert.rejects(addedTo('Birches!', project), /they are called @author\/name/);
  await addedTo(new Blob([new Uint8Array(onPlatform.get('@mia/birches')!.get(1)!)]), project);
  assert.ok(existsSync(join(project, 'added', '@mia', 'birches', '1.tgz')));
  const adding = jacklings(freshHome().folder, ['add', '@mia/birches'], project);
  assert.equal(await adding.ended, 0, adding.said());
  assert.match(adding.said(), /Installed in this project:\n@mia\/birches v2: .*Birches\.\n\s+thing birch\s+A birch\./);
  assert.deepEqual([wants(), installed(project, '@mia/birches'), existsSync(join(project, 'added', '@mia', 'birches', '1.tgz'))], [{ '@jacklings/tiny': '^0.2.0', '@mia/birches': '*' }, '@mia/birches 2.0.0', false]);
});

test('nothing on the platform stands in for a package of npm, nor npm for a JackPack, unless the project names it so', async () => {
  toNpm('@types/logs', '1.0.0');
  toPlatform('@types/logs', 9);
  toNpm('@mia/ivy', '9.0.0');
  toPlatform('@mia/ivy', 1);
  const project = projectWanting({ '@types/logs': '*', '@mia/ivy': '*' }, ['@mia/ivy']);
  await installProject(project);
  assert.deepEqual([installed(project, '@types/logs'), installed(project, '@mia/ivy')], ['@types/logs 1.0.0', '@mia/ivy 1.0.0']);
  // One it uses says in its next version that a package of npm, or another author's, is a JackPack it needs.
  toNpm('@tom/ferns', '9.0.0');
  toPlatform('@tom/ferns', 1);
  toPlatform('@mia/ivy', 2, { dependencies: { '@tom/ferns': '*' }, jacklings: { jackpacks: ['@tom/ferns'] } });
  await assert.rejects(installProject(project), /^Error: @mia\/ivy now needs the JackPack @tom\/ferns, which this project does not name\. To take it: {2}npx jacklings add @tom\/ferns\n/);
  assert.ok(!asked.npm.some(path => path.startsWith('/@tom/')), 'npm is not asked for it');
});

test('adding a JackPack names those it needs too, and says of each by someone else that it is taken at one\'s own risk; one that calls a package of npm a JackPack is refused', async () => {
  const about = (name: string, needs: string[]) => ({ description: name, dependencies: Object.fromEntries(needs.map(one => [one, '*'])), jacklings: { traits: [{ kind: 'thing', name, about: name }], jackpacks: needs } });
  toPlatform('@tom/twigs', 1, about('twig', []));
  toPlatform('@jacklings/bark', 1, about('bark', ['@tom/twigs']));
  toPlatform('@mia/nests', 1, about('nest', ['@jacklings/bark']));
  toPlatform('@mia/traps', 1, about('trap', ['@jacklings/tiny']));
  const project = realpathSync(projectWanting({ '@jacklings/tiny': '^0.2.0' })), adding = jacklings(freshHome().folder, ['add', '@mia/nests'], project);
  assert.equal(await adding.ended, 0, adding.said());
  assert.deepEqual(namedBy(project), ['@jacklings/bark', '@mia/nests', '@tom/twigs']);
  assert.deepEqual(adding.said().match(/^.*Nobody has checked it.*$/gm), ['@mia/nests is a JackPack by mia. Nobody has checked it, and when you test or build with it, it runs on this computer with all your rights, as any program does: take it if you trust mia.', '@tom/twigs is a JackPack by tom. Nobody has checked it, and when you test or build with it, it runs on this computer with all your rights, as any program does: take it if you trust tom.']);
  await assert.rejects(addedTo('@mia/traps', project), { message: '@mia/traps needs the JackPack @jacklings/tiny, but this project has a package of that name from npm: it cannot have both.' });
});

test('a JackPack added as a file brings the JackPacks it needs from the platform, and `jacklings install` installs the project one is in', async () => {
  toPlatform('@mia/moss', 1, { description: 'Moss.', jacklings: { traits: [{ kind: 'thing', name: 'moss', about: 'Moss.' }] } });
  const project = realpathSync(projectWanting({}));
  await addedTo(new Blob([new Uint8Array(jackpacked({ name: '@tom/logs', version: '1.0.0', description: 'Logs.', dependencies: { '@mia/moss': '*' }, jacklings: { traits: [{ kind: 'thing', name: 'log', about: 'A log.' }], jackpacks: ['@mia/moss'] } }))]), project);
  const installing = jacklings(freshHome().folder, ['install'], project);
  assert.equal(await installing.ended, 0, installing.said());
  assert.deepEqual(['@tom/logs', '@mia/moss'].map(name => installed(project, name)), ['@tom/logs 1.0.0', '@mia/moss 1.0.0']);
});

test('a project lent, as the app lends the one it opens, is said at once, and again if it is behind', async () => {
  const project = realpathSync(projectWanting({ '@jacklings/tiny': '^0.2.0' })), library = new Library(freshHome());
  await installProject(project);
  toNpm('@jacklings/tiny', '0.2.1');
  process.env.npm_config_cache = mkdtempSync(join(tmpdir(), 'npm-cache-'));
  const changes: Change[] = [], lending = library.lend([project], change => changes.push(change));
  await until(() => changes.some(one => 'project' in one && one.behind), 'it is said to be behind');
  lending.end();
  assert.deepEqual(changes.filter(one => 'project' in one), [false, true].map(behind => ({ project, installed: true, behind, missing: [], uses: [] })));
  library.close();
});

/** What a JackPack says to be one, needing these. */
const jackpack = (name: string, needs: string[] = []) => ({ description: name, dependencies: Object.fromEntries(needs.map(one => [one, '*'])), jacklings: { traits: [{ kind: 'thing', name, about: name }], ...needs.length && { jackpacks: needs } } });
const manifestOf = (project: string): string => readFileSync(join(project, 'package.json'), 'utf8');
const blobThere = (name: string, version: number) => new Blob([new Uint8Array(onPlatform.get(name)!.get(version)!)]);

test('a JackPack is added by its name with nothing kept beside it, and taken out again, from package.json and node_modules; what another needs stays', async () => {
  toPlatform('@tom/planks', 1, jackpack('plank'));
  toPlatform('@mia/huts', 1, jackpack('hut', ['@tom/planks']));
  toPlatform('@mia/sheds', 1, jackpack('shed', ['@tom/planks']));
  const project = realpathSync(projectWanting({ '@jacklings/tiny': '^0.2.0' }, [])), before = manifestOf(project);
  await addedTo('@mia/huts', project);
  assert.deepEqual(readdirSync(project).sort(), ['node_modules', 'package.json'], 'no file of it is kept');
  await addedTo('@mia/sheds', project);
  await installProject(project, {}, { remove: '@mia/huts' });
  assert.deepEqual([namedBy(project), installed(project, '@tom/planks'), existsSync(join(project, 'node_modules', '@mia', 'huts'))], [['@mia/sheds', '@tom/planks'], '@tom/planks 1.0.0', false]);
  const removing = jacklings(freshHome().folder, ['remove', '@mia/sheds'], project);
  assert.equal(await removing.ended, 0, removing.said());
  assert.match(removing.said(), /@mia\/sheds is removed from this project\.\n$/);
  assert.deepEqual([JSON.parse(manifestOf(project)), existsSync(join(project, 'node_modules', '@tom', 'planks')), await usesOf(project, new Set())], [JSON.parse(before), false, []]);
  await assert.rejects(installProject(project, {}, { remove: '@mia/sheds' }), { message: 'This project does not use @mia/sheds.' });
});

test('where the project cannot be installed with a JackPack added or taken out, its package.json is as it was, and no file stays', async () => {
  toPlatform('@mia/kites', 1, { ...jackpack('kite'), dependencies: { '@jacklings/gone': '^9.0.0' } });
  toPlatform('@mia/bells', 1, jackpack('bell'));
  const project = projectWanting({ '@jacklings/tiny': '^0.2.0' }, []), before = manifestOf(project);
  await assert.rejects(addedTo('@mia/kites', project), /@jacklings\/gone is not on npm/);
  await assert.rejects(addedTo(blobThere('@mia/kites', 1), project), /@jacklings\/gone is not on npm/);
  assert.deepEqual([manifestOf(project), existsSync(join(project, 'added'))], [before, false]);
  await addedTo('@mia/bells', project);
  const added = manifestOf(project), stopped = AbortSignal.abort();
  await assert.rejects(installProject(project, { signal: stopped }, { remove: '@mia/bells' }));
  assert.deepEqual([manifestOf(project), installed(project, '@mia/bells')], [added, '@mia/bells 1.0.0']);
});

test('a stage that imports a JackPack its project has not says which it lacks, and builds once that is added', async () => {
  const project = realpathSync(projectWanting({ '@jacklings/tiny': '^0.2.0' }, [])), library = new Library(freshHome());
  mkdirSync(join(project, 'stages', 'pond'), { recursive: true });
  writeFileSync(join(project, 'stages', 'pond', 'stage.ts'), `import name from '@mia/mills';\nexport default name;\n`);
  toPlatform('@mia/mills', 1, jackpack('mill'));
  await installProject(project);
  library.watch();
  const lending = library.lend([project], () => {}), pond = async () => library.about((await library.get('local/pond'))!);
  const lacking = await pond();
  assert.deepEqual([lacking.state, lacking.lacks], ['broken', ['@mia/mills']], lacking.error ?? '');
  assert.match(lacking.error!, /^stage\.ts:1:\d+: There is no "@mia\/mills": .*npx jacklings add @mia\/mills$/);
  await addedTo('@mia/mills', project);
  await until(async () => !(await pond()).lacks, 'it is built again, and lacks nothing');
  lending.end();
  library.close();
});
