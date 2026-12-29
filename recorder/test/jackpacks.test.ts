// A JackPack packed as npm packs it, added to a project, and used by it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { sandboxReady } from '@jacklings/engine';
import { JACKPACK_BYTES, type TraitAbout } from '@jacklings/host';
import { built, packedJackPack } from '@jacklings/pack';
import { installProject, usersOf, usesOf, type Used } from '../src/jackpacks.ts';
import { folderOf } from './help.ts';

before(() => sandboxReady());

/** A JackPack's traits, made as the SDK makes them: sowing, and a field that brings it. */
const FARMING = `const maker = (kind, name, brings = []) => { let made; const make = () => (made ??= { kind, name, about: name + '.', maker: make, brings }); return Object.defineProperties(make, { name: { value: name }, kind: { value: kind }, about: { value: name + '.' } }); };
export const sow = maker('verb', 'sow');
export const field = maker('thing', 'field', [sow]);
`;
const MANIFEST = `{
    "name": "@tom/farming",
    "description": "Fields to sow.",
    "type": "module",
    "exports": { ".": "./index.js" },
    "jacklings": { "traits": [] },
    "scripts": { "prepack": "node -e \\"require('fs').writeFileSync('ran', '')\\"", "postinstall": "node -e \\"require('fs').writeFileSync('ran', '')\\"" }
}
`;
const LISTED: TraitAbout[] = [{ kind: 'verb', name: 'sow', about: 'sow.' }, { kind: 'thing', name: 'field', about: 'field.' }];

test('a JackPack of someone else is added without their source, and a stage builds and type-checks against it; one npm packed with its source is refused', async () => {
  const stage = (deep: string) => `import { defineStage, wait } from '@jacklings/stage';
import { sow } from '@tom/sowing';
export default defineStage({ title: 'Field', about: 'A field.', teaser: 'Who sows?', rules: ['One sows.'], ends: 'When the time is up.', minutes: { usual: 2, least: 1 }, settings: {},
  phases: () => [{ kind: 'day', title: 'Day', verbs: [wait(), sow({ deep: ${deep} })] }], on: {} });
`;
  const source = { 'package.json': JSON.stringify({ name: '@tom/sowing', description: 'Sowing.', type: 'module', exports: './index.ts', jacklings: { traits: [] } }),
    'index.ts': `import { trait } from '@jacklings/stage';
export const sow = trait.verb('sow', 'Sow.', ({ deep }: { deep: boolean }) => ({ args: {}, does: () => ({ told: deep ? 'Sown deep.' : 'Sown.' }) }));
`, '.env': 'KEY=secret', 'notes.md': 'mine', 'sow.test.ts': '' };
  const ROOT = join(import.meta.dirname, '..', '..'), INSTALLED = join(ROOT, 'node_modules');
  const link = (folder: string) => {
    mkdirSync(join(folder, 'node_modules', '@types'), { recursive: true });
    for (const name of ['@jacklings', join('@types', 'node')]) symlinkSync(join(INSTALLED, name), join(folder, 'node_modules', name), 'junction');
  };
  const theirs = folderOf(source);
  link(theirs);
  const { file } = await packedJackPack(theirs);
  const old = folderOf({ ...source, 'package.json': JSON.stringify({ ...JSON.parse(readFileSync(join(theirs, 'package.json'), 'utf8')), version: '1.0.0' }) });
  execFileSync('npm', ['pack', '--silent', '--pack-destination', old], { cwd: old, stdio: 'ignore' });
  const mine = folderOf({ 'package.json': JSON.stringify({ name: 'mine', private: true, type: 'module' }), 'tsconfig.json': readFileSync(join(ROOT, 'create', 'template', 'tsconfig.json'), 'utf8'), 'stages/field/stage.ts': stage('true') });
  await assert.rejects(addedTo(blobOf(readFileSync(join(old, 'tom-sowing-1.0.0.tgz'))), mine), /not as `jacklings pack` makes one/);
  await addedTo(blobOf(file), mine);
  assert.deepEqual(readdirSync(join(mine, 'node_modules', '@tom', 'sowing')).sort(), ['dist', 'package.json']);
  link(mine);
  assert.deepEqual((await built({ folder: join(mine, 'stages', 'field'), id: 'local/field' })).manifest.packs, [{ name: '@tom/sowing', version: 1 }]);
  const checked = () => execFileSync(process.execPath, [join(INSTALLED, 'typescript', 'bin', 'tsc'), '--noEmit'], { cwd: mine, encoding: 'utf8' });
  checked();
  writeFileSync(join(mine, 'stages', 'field', 'stage.ts'), stage("'very'"));
  assert.throws(checked, (error: { stdout?: string }) => /TS2322/.test(error.stdout ?? ''), 'its types say what the trait takes');
});

test('a JackPack packed is what npm pack makes, and a project adds it, with no script of it run', async () => {
  const folder = folderOf({ 'package.json': MANIFEST, 'index.js': FARMING });
  const { name, file, held } = await packedJackPack(folder, 2);
  assert.deepEqual([name, held], ['tom-farming-v2.jackpack', { name: '@tom/farming', version: 2, card: { title: '@tom/farming', about: 'Fields to sow.', cover: null }, traits: LISTED }]);

  const project = folderOf({ 'package.json': JSON.stringify({ name: 'mine', private: true }), 'added/notes.txt': 'mine' });
  const about = () => JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')) as { dependencies: Record<string, string>; devDependencies?: Record<string, string> };
  await addedTo(blobOf(file), project);
  assert.deepEqual([readdirSync(join(project, 'added', '@tom', 'farming')), about().dependencies['@tom/farming']], [['2.tgz'], 'file:added/@tom/farming/2.tgz']);
  assert.ok(existsSync(join(project, 'node_modules', '@tom', 'farming', 'dist', 'index.js')));
  assert.ok(!existsSync(join(project, 'node_modules', '@tom', 'farming', 'ran')), 'its install script did not run');

  await addedTo(blobOf(await packed({}, 3)), project);
  assert.deepEqual([readdirSync(join(project, 'added', '@tom', 'farming')), about().dependencies['@tom/farming'], readdirSync(join(project, 'added')).sort()],
    [['3.tgz'], 'file:added/@tom/farming/3.tgz', ['@tom', 'notes.txt']], 'the file of the one it replaces goes, nothing else');
  await assert.rejects(addedTo(new Blob(['no jackpack']), project), { message: 'This is no JackPack.' });
});

/** A `.jackpack` of the farming JackPack of this version, its traits listed, with these in its package.json. */
async function packed(more: Record<string, unknown>, version = 1): Promise<Buffer> {
  const folder = folderOf({ 'package.json': JSON.stringify({ ...JSON.parse(MANIFEST), scripts: {}, jacklings: { traits: LISTED }, ...more }), 'index.js': FARMING });
  return (await packedJackPack(folder, version)).file;
}
const blobOf = (file: Buffer) => new Blob([new Uint8Array(file)]);
/** The project installed with this file added, as the app and `jacklings add` do. */
const addedTo = (file: Blob, project: string) => installProject(project, {}, { add: file });

test('a JackPack added is kept by its name and version, one place each; a file another dependency points at stays', async () => {
  const project = folderOf({ 'package.json': JSON.stringify({ name: 'mine', devDependencies: { old: 'file:added/@a/b/1.tgz' } }) });
  await addedTo(blobOf(await packed({ name: '@a/b' })), project);
  await addedTo(blobOf(await packed({ name: 'a-b' })), project);
  assert.deepEqual([readdirSync(join(project, 'added', '@a', 'b')), readdirSync(join(project, 'added', 'a-b'))], [['1.tgz'], ['1.tgz']], '@a/b and a-b are kept apart');
  await addedTo(blobOf(await packed({ name: '@a/b' }, 2)), project);
  assert.deepEqual(readdirSync(join(project, 'added', '@a', 'b')).sort(), ['1.tgz', '2.tgz'], 'a development dependency still points at the old file');

  const dev = folderOf({ 'package.json': JSON.stringify({ name: 'mine', devDependencies: { '@a/b': '1.0.0' } }) });
  await addedTo(blobOf(await packed({ name: '@a/b' })), dev);
  assert.deepEqual(JSON.parse(readFileSync(join(dev, 'package.json'), 'utf8')), { name: 'mine', devDependencies: { '@a/b': 'file:added/@a/b/1.tgz' }, jacklings: { jackpacks: ['@a/b'] } }, 'where it is depended on already');
});

test('a JackPack is added only into the project itself, never one it writes, and only one whose dependencies are on the npm registry', async () => {
  const outside = folderOf({ 'secret.txt': 'mine' }), file = await packed({});
  const linked = folderOf({ 'package.json': '{"name":"mine"}' });
  symlinkSync(outside, join(linked, 'added'));
  await assert.rejects(addedTo(blobOf(file), linked), { message: `${join(linked, 'added')} is a link: a JackPack is kept in a folder of the project itself.` });
  const through = folderOf({ 'package.json': '{"name":"mine"}', 'added/@tom/x.txt': '' });
  symlinkSync(join(outside, 'secret.txt'), join(through, 'added', '@tom', 'farming'));
  await assert.rejects(addedTo(blobOf(file), through), /added\/@tom\/farming is a link/);
  const planted = folderOf({ 'package.json': '{"name":"mine"}', 'added/@tom/farming/x.txt': '' });
  symlinkSync(join(outside, 'secret.txt'), join(planted, 'added', '@tom', 'farming', '1.tgz'));
  await addedTo(blobOf(file), planted);
  assert.equal(readFileSync(join(outside, 'secret.txt'), 'utf8'), 'mine', 'a link where the file goes is replaced, not written through');
  assert.deepEqual([readdirSync(outside), JSON.parse(readFileSync(join(planted, 'package.json'), 'utf8')).dependencies], [['secret.txt'], { '@tom/farming': 'file:added/@tom/farming/1.tgz' }]);

  const writing = folderOf({ 'package.json': '{"name":"mine"}', 'jackpacks/farming/package.json': JSON.stringify({ name: '@tom/farming' }) });
  await assert.rejects(addedTo(blobOf(file), writing), { message: `@tom/farming is written in this project, in ${join(writing, 'jackpacks', 'farming')}: a JackPack it writes is not added to it.` });
  const git = folderOf({ 'package.json': JSON.stringify({ ...JSON.parse(MANIFEST), version: '1.0.0', scripts: undefined, exports: './dist/index.js', jacklings: { traits: LISTED }, peerDependencies: { fences: 'file:../fences' } }), 'dist/index.js': FARMING });
  execFileSync('npm', ['pack', '--silent', '--pack-destination', git], { cwd: git, stdio: 'ignore' });
  await assert.rejects(addedTo(blobOf(readFileSync(join(git, 'tom-farming-1.0.0.tgz'))), writing), /wants fences as "file:\.\.\/fences"/);
});

test('a project uses the JackPacks it depends on, also for development, but does not write: from npm once installed, from a file in it once it is there', async () => {
  const file = await packed({}), outside = join(mkdtempSync(join(tmpdir(), 'outside-')), 'farming.tgz');
  writeFileSync(outside, file);
  const listing = (name: string) => JSON.stringify({ name, version: '2.0.0', description: 'Bodies.', jacklings: { traits: [{ kind: 'verb', name: 'walk', about: 'Walk.' }] } });
  const project = folderOf({
    'package.json': JSON.stringify({
      dependencies: { '@tom/farming': 'file:added/@tom/farming/1.tgz', '@jacklings/social': '^0.2.0', '@mia/fences': '*', tools: '1.0.0', '../../../body': '1.0.0' },
      devDependencies: { '@jacklings/body': '^0.2.0', far: `file:${outside}`, huge: 'file:added/huge.tgz', folder: 'file:added/folder.tgz' },
    }),
    'node_modules/@jacklings/body/package.json': listing('@jacklings/body'), 'node_modules/@mia/fences/package.json': listing('@mia/fences'), 'node_modules/tools/package.json': '{}',
    'body/package.json': listing('@jacklings/body'), 'added/folder.tgz/x.txt': '', 'added/huge.tgz': '',
  });
  mkdirSync(join(project, 'added', '@tom', 'farming'), { recursive: true });
  writeFileSync(join(project, 'added', '@tom', 'farming', '1.tgz'), file);
  truncateSync(join(project, 'added', 'huge.tgz'), JACKPACK_BYTES + 1);
  assert.deepEqual(await usesOf(project, new Set(['@mia/fences'])), [
    { name: '@jacklings/body', from: 'npm', wants: '^0.2.0', installed: true, jackpack: { name: '@jacklings/body', version: 2, card: { title: '@jacklings/body', about: 'Bodies.', cover: null }, traits: [{ kind: 'verb', name: 'walk', about: 'Walk.' }] } },
    { name: '@tom/farming', from: 'file', wants: 'file:added/@tom/farming/1.tgz', installed: false, jackpack: { name: '@tom/farming', version: 1, card: { title: '@tom/farming', about: 'Fields to sow.', cover: null }, traits: LISTED } },
  ] satisfies Used[], 'not one not installed (social), one written here (fences), a package that is no JackPack (tools), a name that is none, a file outside the project, one too big, nor a folder');
  const named = folderOf({ 'package.json': JSON.stringify({ dependencies: { '@jacklings/body': '*', '@jacklings/social': '*' }, jacklings: { jackpacks: ['@jacklings/body', '@jacklings/social'] } }), 'node_modules/@jacklings/body/package.json': listing('@jacklings/body') });
  assert.deepEqual((await usesOf(named, new Set())).map(({ name, from, installed, jackpack }) => [name, from, installed, jackpack?.version]),
    [['@jacklings/body', 'platform', true, 2], ['@jacklings/social', 'platform', false, undefined]], 'one it names is used, also while it is not installed yet');
});

test('who uses a JackPack in a project: the stages that import it, also one that does not build, and the JackPacks that need it', async () => {
  const importing = (path: string, more = '') => `import { fence } from '${path}';\nimport './more.ts';\n${more}export default fence;\n`;
  const project = folderOf({
    'package.json': JSON.stringify({ dependencies: { '@mia/fences': '*', '@mia/yards': '*' }, jacklings: { jackpacks: ['@mia/fences', '@mia/yards'] } }),
    'stages/treehouse/stage.ts': importing('@mia/fences/gates', "import './gone.ts';\n"), 'stages/treehouse/more.ts': "import '@mia/fences';", 'stages/pond/stage.ts': importing('@mia/water'), 'stages/pond/more.ts': '',
    'jackpacks/farm/package.json': JSON.stringify({ name: '@tom/farm', dependencies: { '@mia/fences': '*' } }),
    'node_modules/@mia/yards/package.json': JSON.stringify({ name: '@mia/yards', version: '1.0.0', description: 'Yards.', dependencies: { '@mia/fences': '*' }, jacklings: { traits: LISTED, jackpacks: ['@mia/fences'] } }),
  });
  assert.deepEqual(await usersOf(project, '@mia/water'), [{ id: 'local/pond', kind: 'stage' }]);
  assert.deepEqual((await usersOf(project, '@mia/fences')).map(one => one.id).sort(), ['@mia/yards', '@tom/farm', 'local/treehouse']);
});
