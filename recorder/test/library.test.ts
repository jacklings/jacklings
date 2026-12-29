// The library: a folder of one's own lent and watched, with the packages it is built from; a stage or a lens from a file.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { heldTime, sandboxReady, Scene } from '@jacklings/engine';
import { toFile, fromFile, usualParams } from '@jacklings/host';
import { Library, type Change, type FiledKept } from '../src/library.ts';
import { foldersIn } from '@jacklings/pack';
import { folderOf, freshHome, MEADOW, until } from './help.ts';

const home = freshHome(), library = new Library(home);

before(async () => {
  await sandboxReady();
  await library.open();
});
after(() => library.close());

const LENS = `import { lens } from '@jacklings/lens';
export default lens({ title: 'Count', about: 'Counts the lines.', makes: ['table'], make: ({ scene }) => ({ table: { title: 'Lines', columns: ['lines'], rows: [[String(scene.record.length)]] } }) });
`;
/** A JackPack's verb, made as the SDK makes one. */
const FARMING = (about: string) => `export const sow = Object.assign(() => made, { kind: 'verb' });
const made = { kind: 'verb', name: 'sow', about: '${about}', args: {}, brings: [], maker: sow, does: () => ({ told: 'Sown.' }) };
`;
/** A folder of this name, in a folder of its own, with these files. */
const named = (name: string, files: Record<string, string | Buffer>) => join(realpathSync(folderOf(Object.fromEntries(Object.entries(files).map(([path, content]) => [join(name, path), content])))), name);

/** The stage or lens a library keeps under this id. */
async function filed(id: string, from = library): Promise<FiledKept> {
  const one = await from.get(id);
  assert.ok(one && one.kind !== 'jackpack', `${id} is a stage or a lens`);
  return one;
}

/** What is in a folder, lent to a library: the stage or lens in it once it is built. */
async function lentFrom(folder: string, into = library): Promise<FiledKept> {
  let id = '';
  into.lend([folder], change => void ('id' in change && (id = change.id)));
  await until(() => id, 'it is lent');
  return filed(id, into);
}

const farmed = MEADOW.replace("import { BLOCK, defineStage, trait } from '@jacklings/stage';", "import { BLOCK, defineStage, trait } from '@jacklings/stage';\nimport { sow } from '@tom/farming';")
  .replace('verbs: [look()]', 'verbs: [look(), sow()]');

test('a folder lent is a stage of one\'s own for as long as it is lent, and not remembered', async () => {
  const folder = named('meadow', { 'stage.ts': MEADOW }), one = await lentFrom(folder);
  assert.deepEqual([one.id, one.kind, one.origin, one.folder, one.error, one.built!.card.title], ['local/meadow', 'stage', 'lent', folder, null, 'Meadow']);
  assert.equal(library.about(one).folder, folder);
  const again = new Library(home);
  await again.open();
  assert.equal(await again.get('local/meadow'), undefined, 'it is not remembered');
  again.close();
});

test('a save that does not build leaves the last good build, and says why with file and line; the next good save is built', async () => {
  const one = (await filed('local/meadow')), file = join(one.folder!, 'stage.ts'), good = one.built!;
  library.watch();
  writeFileSync(file, MEADOW.replace('usual: 10,', 'usual: ,'));
  await until(() => one.error, 'the broken save is noticed');
  assert.match(one.error!, /^stage\.ts:\d+:\d+: Unexpected ","/);
  assert.equal(one.built, good);
  assert.equal(library.about(one).state, 'broken');
  writeFileSync(file, MEADOW.replace("title: 'Meadow'", "title: 'Pasture'"));
  await until(() => !one.error, 'the mended save is built');
  assert.equal(one.built!.card.title, 'Pasture');
  writeFileSync(file, MEADOW);
  await until(() => one.built!.card.title === 'Meadow', 'saved back');
});

test('every save is a new builtAt: one that changes nothing in the build, and one that does not build', async () => {
  const one = (await filed('local/meadow')), file = join(one.folder!, 'stage.ts'), build = library.about(one).build;
  const unchanged = one.builtAt!;
  writeFileSync(file, MEADOW);
  await until(() => one.builtAt! > unchanged, 'the same save is built again');
  assert.deepEqual([library.about(one).build, library.about(one).state], [build, 'built']);
  const broken = one.builtAt!;
  writeFileSync(file, MEADOW.replace('usual: 10,', 'usual: ,'));
  await until(() => one.error && one.builtAt! > broken, 'the broken save is tried');
  assert.equal(library.about(one).builtAt, one.builtAt);
  writeFileSync(file, MEADOW);
  await until(() => !one.error, 'the mended save is built');
});

test('a stage lent is shared as a file under the id and version it is published as, and installed from such a file, as its author built it; one lent is not replaced', async () => {
  const { name, file } = await library.shared('local/meadow', { id: 'mia/meadow', version: 3 });
  assert.deepEqual([name, (await fromFile(new Blob([new Uint8Array(file)]))).manifest.id], ['meadow.jackstage', 'mia/meadow']);
  const one = await library.install(new Blob([new Uint8Array(file)]), 'stage');
  assert.deepEqual([one.id, one.origin, one.built!.manifest.version, one.folder], ['mia/meadow', 'installed', 3, undefined]);
  assert.ok(existsSync(join(home.installed, 'mia', 'meadow.jackstage')));
  await assert.rejects(library.install(new Blob([new Uint8Array(file)]), 'lens'), /This is no lens: a lens's file ends in \.jacklens\./);
  const again = new Library(home);
  await again.open();
  assert.deepEqual((await again.all()).filter((kept): kept is FiledKept => kept.id.startsWith('mia/') && kept.kind === 'stage').map(kept => [kept.id, kept.origin, kept.built!.card.title]), [['mia/meadow', 'installed', 'Meadow']]);
  again.close();
  await assert.rejects(library.install(new Blob([new Uint8Array((await library.shared('local/meadow')).file)]), 'stage'), /This is no stage and no lens\./, 'one as built here is LOCAL\'s');
  await assert.rejects(library.shared('local/meadow', { id: 'local/meadow', version: 1 }), { message: 'local/meadow is published under an author\'s id, author/name, not local\'s, and a version from 1 on: not local/meadow v1.' });
  await assert.rejects(library.shared('mia/meadow', { id: 'tom/meadow', version: 1 }), { message: 'mia/meadow is not written on this computer: only a stage or a lens lent from a project is published.' });
  await assert.rejects(library.install(new Blob(['nothing']), 'stage'), /is no stage and no lens/);
  const held = await library.loaded('mia/meadow'), scene = new Scene(held.stage!, { time: heldTime(), params: { ...usualParams(held.stage!, ''), settings: { minutes: 0 } }, edition: held.edition });
  scene.start();
  assert.match(await scene.act(1, 'look', {}), /^Grass all around./);
  assert.deepEqual(scene.about().stage, { id: 'mia/meadow', version: 3, build: library.about(one).build });
  held.close();
});

test('an installed one says which SDK it was built with, and whether a newer one is here', async () => {
  const { file } = await library.shared('local/meadow', { id: 'tom/old', version: 1 }), old = await fromFile(new Blob([new Uint8Array(file)]));
  const one = await library.install(await toFile({ ...old, manifest: { ...old.manifest, sdk: '0.1.9' } }), 'stage');
  assert.deepEqual([library.about(one).sdk, library.about(one).newerSdk], ['0.1.9', true]);
});

test('a lens of one\'s own is a lens, shared as a .jacklens', async () => {
  const one = await lentFrom(named('count', { 'lens.ts': LENS }));
  assert.deepEqual([one.kind, one.error, one.built!.card.title], ['lens', null, 'Count']);
  assert.ok((await library.lenses()).some(lens => lens.id === 'local/count'));
  assert.equal((await library.shared('local/count')).name, 'count.jacklens');
});

test('lenses run makers first; a lens that would close a circle of uses is refused: lent, its last good build stays; installed, it is not kept', async () => {
  const kinds = (title: string, uses: string, makes: string) => `import { lens } from '@jacklings/lens';\nexport default lens({ title: '${title}', about: 'For a test.', uses: [${uses}], makes: [${makes}], make: () => ({}) });\n`;
  const backing = library.lend([named('back', { 'lens.ts': kinds('Back', "'film'", "'words'") })], () => {});
  await until(async () => { const one = await library.get('local/back'); return one?.kind === 'lens' && one.built; }, 'a lens that uses a film is built while nothing makes one');
  const back = (await library.shared('local/back', { id: 'mia/back', version: 1 })).file;
  backing.end();
  await until(async () => !await library.get('local/back'), 'its lending ends');
  const project = realpathSync(folderOf({ 'package.json': '{}', 'lenses/cut/lens.ts': kinds('Cut', "'words'", "'film'"), 'lenses/naming/lens.ts': kinds('Naming', '', "'words'") }));
  library.watch();
  const told: Change[] = [], lending = library.lend([project], change => told.push(change));
  await until(() => told.filter(one => 'state' in one && one.state === 'built').length === 2, 'both are built');
  const ids = (await library.lenses()).map(lens => lens.id);
  assert.ok(ids.indexOf('local/naming') < ids.indexOf('local/cut'), 'what makes words runs before what uses them');
  const naming = await filed('local/naming');
  writeFileSync(join(project, 'lenses/naming/lens.ts'), kinds('Naming', "'film'", "'words'"));
  await until(() => naming.error, 'the save that closes a circle is refused');
  assert.equal(naming.error, 'These lenses use what each other makes, round in a circle: local/cut, local/naming.');
  assert.deepEqual(naming.built!.manifest.lens, { uses: [], makes: ['words'] });
  await assert.rejects(library.install(new Blob([new Uint8Array(back)]), 'lens'), { message: 'These lenses use what each other makes, round in a circle: local/cut, mia/back.' });
  assert.equal(await library.get('mia/back'), undefined);
  lending.end();
});

test('a stage is built with the packages it imports from its node_modules, and again when one of them is saved', async () => {
  const project = realpathSync(folderOf({
    'node_modules/@tom/farming/package.json': JSON.stringify({ name: '@tom/farming', version: '1.0.0', type: 'module', main: 'index.js' }),
    'node_modules/@tom/farming/index.js': FARMING('Sow a seed.'),
    'hill/stage.ts': farmed,
  }));
  const hill = await lentFrom(join(project, 'hill'));
  assert.equal(hill.error, null);
  assert.deepEqual(hill.built!.manifest.traits.filter(one => one.pack), [{ kind: 'verb', name: 'sow', about: 'Sow a seed.', pack: '@tom/farming' }]);
  assert.deepEqual(hill.built!.manifest.packs, [{ name: '@tom/farming', version: 1 }]);
  assert.equal(hill.built!.manifest.stage!.verbs.sow!.about, 'Sow a seed.');
  writeFileSync(join(project, 'node_modules', '@tom', 'farming', 'index.js'), FARMING('Plant a seed.'));
  await until(() => hill.built!.manifest.stage!.verbs.sow!.about === 'Plant a seed.', 'the stage is built again with the saved package');
  const pit = await lentFrom(named('pit', { 'stage.ts': farmed }));
  assert.match(pit.error!, /^stage\.ts:2:\d+: There is no "@tom\/farming": install it/);
  assert.equal(pit.built, null);
});

test('a save in one stage of a project builds that one again, the others not; nor does lending the project once more', async () => {
  const project = realpathSync(folderOf({ 'package.json': '{}', 'stages/a/stage.ts': MEADOW, 'stages/b/stage.ts': MEADOW }));
  library.watch();
  const first: Change[] = [], lending = library.lend([project], change => first.push(change));
  await until(() => first.filter(one => 'state' in one && one.state === 'built').length === 2, 'both are built');
  const [a, b] = [(await filed('local/a')), (await filed('local/b'))], since = b.builtAt;
  const saved = async (files: Record<string, string>, what: string) => {
    const at = a.builtAt!;
    for (const [file, text] of Object.entries(files)) writeFileSync(join(project, 'stages/a', file), text);
    await until(() => a.builtAt! > at, what);
    await new Promise(done => setTimeout(done, 1500));
  };
  await saved({
    'title.ts': "export const title = 'Lea';",
    'stage.ts': MEADOW.replace("import { BLOCK, defineStage, trait } from '@jacklings/stage';", "$&\nimport { title } from './title.ts';").replace("title: 'Meadow'", 'title'),
  }, 'a is built with a file it imports now');
  await saved({ 'title.ts': "export const title = 'Field';" }, 'a is built again when that file is saved');
  assert.deepEqual([a.error, a.built!.card.title, b.builtAt], [null, 'Field', since]);
  const told = [['local/a', 'built', a.builtAt], ['local/b', 'built', since]];
  const again: Change[] = [], other = library.lend([project], change => again.push(change));
  await until(() => again.filter(one => 'id' in one).length === 2, 'the second lending is told of both');
  await new Promise(done => setTimeout(done, 1500));
  assert.deepEqual(again.flatMap(one => ('builtAt' in one ? [[one.id, one.state, one.builtAt]] : [])).sort(), told);
  other.end();
  lending.end();
});

test('a project lent is told installed or not, and again when that changes; what is lent in it is built again then', async () => {
  const project = realpathSync(folderOf({
    'package.json': JSON.stringify({ dependencies: { '@tom/farming': '1.0.0' }, devDependencies: { tools: '1.0.0' } }),
    'stages/field/stage.ts': farmed,
  }));
  library.watch();
  const changes: Change[] = [], installed = () => changes.flatMap(one => ('project' in one ? [[one.project, one.installed]] : []));
  const lending = library.lend([join(project, 'stages', 'field')], change => changes.push(change));
  await until(() => changes.some(one => 'id' in one && one.state === 'broken'), 'it does not build without its packages');
  assert.deepEqual(installed(), [[project, false]]);
  const field = (await filed('local/field'));
  mkdirSync(join(project, 'node_modules', '@tom', 'farming'), { recursive: true });
  writeFileSync(join(project, 'node_modules', '@tom', 'farming', 'index.js'), FARMING('Sow a seed.'));
  writeFileSync(join(project, 'node_modules', '@tom', 'farming', 'package.json'), JSON.stringify({ name: '@tom/farming', version: '1.0.0', type: 'module', main: 'index.js' }));
  await new Promise(done => setTimeout(done, 1500));
  assert.deepEqual([installed(), field.error !== null], [[[project, false]], true], 'one package is not all');
  mkdirSync(join(project, 'node_modules', 'tools'));
  writeFileSync(join(project, 'node_modules', 'tools', 'package.json'), '{}');
  await new Promise(done => setTimeout(done, 1500));
  assert.deepEqual([installed(), field.error !== null], [[[project, false]], true], 'npm has not finished');
  writeFileSync(join(project, 'node_modules', '.package-lock.json'), '{}');
  await until(() => installed().length === 2, 'installed is told');
  assert.deepEqual(installed()[1], [project, true]);
  await until(() => field.error === null, 'it is built again once installed');
  const built = field.builtAt!;
  utimesSync(join(project, 'node_modules', '.package-lock.json'), new Date(), new Date(Date.now() + 5000));
  await until(() => field.builtAt! > built, 'installed again, it is built again');
  assert.equal(installed().length, 2, 'installed is not told again');
  rmSync(join(project, 'node_modules', 'tools'), { recursive: true });
  await until(() => installed().length === 3, 'not installed is told');
  assert.deepEqual(installed()[2], [project, false]);
  lending.end();
  const bare: Change[] = [], other = library.lend([named('bare', { 'stage.ts': MEADOW })], change => bare.push(change));
  await until(() => bare.some(one => 'id' in one && one.state === 'built'), 'a stage of no project is built');
  await new Promise(done => setTimeout(done, 1500));
  assert.deepEqual(bare.filter(one => 'project' in one), [], 'and no project is told');
  other.end();
});

/** A JackPack's thing, made as the SDK makes one. */
const FENCES = (about: string) => `export const fence = Object.defineProperties(() => made, { name: { value: 'fence' }, kind: { value: 'thing' }, about: { value: '${about}' } });
const made = { kind: 'thing', name: 'fence', about: '${about}', what: 'block', fixed: true, falls: false, brings: [], maker: fence };
`;

test('the JackPacks written in a project are lent with it, called by their npm name, and built again on every save, like the stages that import them', async () => {
  const project = realpathSync(folderOf({
    'package.json': JSON.stringify({ name: 'yards', workspaces: ['jackpacks/*'] }),
    'jackpacks/fences/package.json': JSON.stringify({ name: '@mia/fences', version: '1.0.0', description: 'Fences.', type: 'module', exports: './index.js', jacklings: { traits: [] } }),
    'jackpacks/fences/index.js': FENCES('A fence.'),
    'stages/yard/stage.ts': MEADOW.replace("import { BLOCK, defineStage, trait } from '@jacklings/stage';", "import { BLOCK, defineStage, trait } from '@jacklings/stage';\nimport { fence } from '@mia/fences';").replace('things: [grass()]', 'things: [grass(), fence()]'),
  })), fences = join(project, 'jackpacks', 'fences');
  mkdirSync(join(project, 'node_modules', '@mia'), { recursive: true });
  symlinkSync(join('..', '..', 'jackpacks', 'fences'), join(project, 'node_modules', '@mia', 'fences'));
  writeFileSync(join(project, 'node_modules', '.package-lock.json'), '{}');
  library.watch();
  const changes: Change[] = [], lending = library.lend([project], change => changes.push(change));
  const said = (id: string) => changes.filter(one => 'id' in one && one.id === id).map(one => 'id' in one && one.state);
  await until(() => said('@mia/fences').includes('built') && said('local/yard').includes('built'), 'the JackPack and the stage that imports it are built');
  const kept = (await library.get('@mia/fences'))!;
  assert.deepEqual(library.about(kept), {
    id: '@mia/fences', kind: 'jackpack', origin: 'lent', folder: fences, state: 'built', error: null, builtAt: kept.builtAt,
    version: 1, card: { title: '@mia/fences', about: 'Fences.', cover: false }, traits: [{ kind: 'thing', name: 'fence', about: 'A fence.' }],
  });
  assert.deepEqual((await filed('local/yard')).built!.manifest.packs, [{ name: '@mia/fences', version: 1 }]);
  const yard = (await filed('local/yard'));
  writeFileSync(join(fences, 'index.js'), FENCES('A tall fence.'));
  await until(() => library.about(kept).traits?.[0]?.about === 'A tall fence.', 'the JackPack is built again on a save');
  await until(() => yard.built!.manifest.traits.some(one => one.about === 'A tall fence.'), 'the stage that imports it too');

  const projectLines = () => changes.flatMap(one => ('project' in one ? [one] : []));
  assert.deepEqual(projectLines()[0], { project, installed: true, behind: false, missing: [], uses: [] });
  assert.ok(!changes.some(one => 'state' in one && one.state === 'refused'), 'nothing is refused for being built already');

  const about = join(fences, 'package.json'), named = readFileSync(about, 'utf8');
  writeFileSync(about, named.replace('@mia/fences', '@tom/fences'));
  await until(() => said('@tom/fences').includes('built') && said('local/yard').at(-1) === 'broken', 'renamed, it builds under any scope, and the stage that imports it by its old name does not');
  assert.equal((await filed('local/yard')).error, `stage.ts:2:23: "@mia/fences" is imported, but the package found for it is called @tom/fences (${fences}): install again (npx jacklings install), or import it by its name.`);
  writeFileSync(about, named);
  await until(() => said('local/yard').at(-1) === 'built', 'named back, it builds');

  mkdirSync(join(project, 'jackpacks', 'gates'));
  writeFileSync(join(project, 'jackpacks', 'gates', 'package.json'), JSON.stringify({ name: '@mia/gates', version: '1.0.0', description: 'Gates.' }));
  await until(() => said('@mia/gates').includes('broken'), 'a package in jackpacks/ without its list is a JackPack that does not build');
  assert.equal((await library.get('@mia/gates'))!.error, `@mia/gates lists no traits: \`jacklings describe\` in ${join(project, 'jackpacks', 'gates')} lists them in its package.json, under "jacklings": { "traits" }.`);
  await until(() => projectLines().at(-1)!.installed === false, 'npm has not linked it yet: the project is not installed');
  lending.end();
  await until(() => !library.ids().includes('@mia/fences'), 'it goes when its lending ends');
});

test('two projects lent with a stage of one name: the second is refused, as both would be local/pond', async () => {
  const one = folderOf({ 'package.json': '{}', 'stages/pond/stage.ts': MEADOW }), other = realpathSync(folderOf({ 'package.json': '{}', 'stages/pond/stage.ts': MEADOW }));
  const first = library.lend([one], () => {});
  await until(async () => (await library.get('local/pond'))?.folder === join(realpathSync(one), 'stages', 'pond'), 'the first is lent');
  const changes: Change[] = [], second = library.lend([other], change => changes.push(change)), folder = join(other, 'stages', 'pond');
  await until(() => changes.some(change => 'state' in change && change.state === 'refused'), 'the second is refused');
  assert.deepEqual(changes.filter(change => 'state' in change && change.state === 'refused'), [{ folder, state: 'refused', error: `local/pond is in ${join(realpathSync(one), 'stages', 'pond')} already, and in ${folder}: a stage is called by its folder's name.` }]);
  assert.deepEqual(library.refused().filter(claim => 'folder' in claim && claim.folder === folder).map(claim => claim.from), ['lent']);
  second.end();
  first.end();
});

test('an installed one is deleted; one lent is not, it goes when its lending ends', async () => {
  library.remove('mia/meadow');
  assert.deepEqual([await library.get('mia/meadow'), existsSync(join(home.installed, 'mia', 'meadow.jackstage'))], [undefined, false]);
  assert.throws(() => library.remove('local/hill'), /local\/hill is lent from .*: it goes when that ends\./);
});

test('a stage lent or installed carries the licence its code states with the text beside it; without the text it does not build, saying what is missing', async () => {
  const other = new Library(freshHome()), licensed = MEADOW.replace("title: 'Meadow'", "title: 'Meadow', license: 'MIT'");
  await other.open();
  const made = await lentFrom(named('meadow', { 'stage.ts': licensed, LICENSE: 'Graze.' }), other);
  const installed = await other.install(new Blob([new Uint8Array((await other.shared(made.id, { id: 'mia/meadow', version: 1 })).file)]), 'stage');
  for (const { built } of [made, installed]) assert.deepEqual([built!.card.license, built!.card.licenseText], ['MIT', 'Graze.']);
  const { card } = other.about(installed);
  assert.deepEqual([card!.license, 'licenseText' in card!], ['MIT', false], 'it is listed without the text, which is served on its own');
  const bare = await lentFrom(named('bare', { 'stage.ts': licensed }), other);
  assert.match(bare.error ?? '', /Its license is "MIT", but the text is missing: put it in a file called LICENSE beside it/);
  other.close();
});

test('an installed stage keeps its cover; a file among the installed ones that is no stage or lens is left alone', async () => {
  const fresh = freshHome(), other = new Library(fresh), jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  await other.open();
  const made = await lentFrom(named('meadow', { 'stage.ts': MEADOW, 'cover.jpg': jpeg }), other);
  const installed = await other.install(new Blob([new Uint8Array((await other.shared('local/meadow', { id: 'mia/meadow', version: 1 })).file)]), 'stage');
  assert.ok(made.built!.card.cover && installed.built!.card.cover === made.built!.card.cover);
  writeFileSync(join(fresh.installed, '.DS_Store'), '');
  const again = new Library(fresh);
  await again.open();
  assert.equal((await filed('mia/meadow', again)).built!.card.cover, made.built!.card.cover);
  other.close();
  again.close();
});

test('only a project or a folder with a stage or a lens is lent: not the home folder, not the root of a disk, not any folder', () => {
  const refused = (folder: string) => assert.throws(() => library.lend([folder], () => {}), (error: Error) => !error.message.includes('\n') && /: lend a project, or a folder with a stage or a lens\.$/.test(error.message));
  refused(homedir());
  refused('/');
  refused(folderOf({ 'stages/meadow/stage.ts': MEADOW }));
  assert.throws(() => library.lend([join(folderOf({}), 'nowhere')], () => {}), /There is no folder/);
  library.lend([folderOf({ 'stage.ts': MEADOW.replace("title: 'Meadow'", "title: 'Lent'") })], () => {}).end();
});

test('a project is looked into three folders deep, not into node_modules, dot-folders or another project', () => {
  const project = realpathSync(folderOf({
    'package.json': '{}', 'stages/meadow/stage.ts': MEADOW, 'a/b/pond/stage.ts': MEADOW, 'a/b/c/deep/stage.ts': MEADOW,
    'node_modules/x/stage.ts': MEADOW, '.hidden/stage.ts': MEADOW, 'other/package.json': '{}', 'other/inner/stage.ts': MEADOW,
  }));
  assert.deepEqual(foldersIn(project).found.map(one => one.id), ['local/pond', 'local/meadow']);
});

test('a folder in a lending that cannot be read is said, and the rest of the lending stays', { skip: process.getuid?.() === 0 }, async () => {
  const project = realpathSync(folderOf({ 'package.json': '{}', 'stages/fen/stage.ts': MEADOW })), locked = join(project, 'locked');
  mkdirSync(locked);
  chmodSync(locked, 0);
  try {
    const changes: Change[] = [], lending = library.lend([project], change => changes.push(change));
    await until(() => changes.some(one => 'state' in one && one.state === 'built'), 'the fen is built');
    assert.deepEqual(changes.filter(one => 'state' in one && one.state === 'refused').map(one => 'state' in one && one.state === 'refused' && [one.folder, /cannot be read/.test(one.error)]), [[locked, true]]);
    assert.ok(library.ids().includes('local/fen'));
    lending.end();
  } finally {
    chmodSync(locked, 0o755);
  }
});
