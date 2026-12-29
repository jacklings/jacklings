// A JackPack: the list of its traits written into its package.json and nothing else changed there, and packed with what
// its users need and nothing else, the same bytes from the same folder.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { before, test } from 'node:test';
import { sandboxReady } from '@jacklings/engine';
import { carriedIn, jackpackIn, packageFiles } from '@jacklings/host';
import { coverOf } from '@jacklings/scene';
import { described, packedJackPack, withoutValue, withValue } from '../src/index.ts';

before(() => sandboxReady());

function folderOf(files: Record<string, string | Uint8Array>): string {
  const folder = mkdtempSync(join(tmpdir(), 'jackpack-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  return folder;
}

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
    "files": ["index.js"],
    "jacklings": { "traits": [] },
    "scripts": { "prepack": "node -e \\"require('fs').writeFileSync('ran', '')\\"", "postinstall": "node -e \\"require('fs').writeFileSync('ran', '')\\"" }
}
`;
const LISTED = [{ kind: 'verb', name: 'sow', about: 'sow.' }, { kind: 'thing', name: 'field', about: 'field.' }];

test('a value is set in a JSON text, and all else in it stays as it was written', () => {
  const text = '{\n\t"name": "x",  "files": [ "a" ],\n\t"jacklings": { "keep": "tom" }\n}\n';
  const set = withValue(text, ['jacklings', 'traits'], [1]);
  assert.deepEqual(JSON.parse(set), { name: 'x', files: ['a'], jacklings: { keep: 'tom', traits: [1] } });
  assert.ok(set.startsWith('{\n\t"name": "x",  "files": [ "a" ],\n\t"jacklings": { "keep": "tom",'));
  assert.equal(withValue(set, ['jacklings', 'traits'], [1]), set, 'set again, it does not change');
  assert.deepEqual(JSON.parse(withValue('{"a": "}"}', ['jacklings', 'traits'], [])), { a: '}', jacklings: { traits: [] } });
  const oneLine = withValue('{"name":"x","jacklings":{"traits":[]}}', ['jacklings', 'traits'], [{ kind: 'verb' }]);
  assert.equal(withValue(oneLine, ['jacklings', 'traits'], [{ kind: 'verb' }]), oneLine, 'set again in a text of one line, it does not change');
  assert.throws(() => withValue('{"jacklings": []}', ['jacklings', 'traits'], []), /"jacklings" is no object/);
});

test('a value is taken out of a JSON text, and all else in it stays as it was written', () => {
  const text = '{\n  "a": { "x": 1,  "y": [2, "}"], "z": 3 },\n  "b": {}\n}\n';
  assert.equal(withoutValue(text, ['a', 'y']), '{\n  "a": { "x": 1, "z": 3 },\n  "b": {}\n}\n');
  assert.equal(withoutValue(text, ['a', 'x']), '{\n  "a": { "y": [2, "}"], "z": 3 },\n  "b": {}\n}\n');
  assert.equal(withoutValue(text, ['b']), '{\n  "a": { "x": 1,  "y": [2, "}"], "z": 3 }\n}\n');
  assert.equal(withoutValue('{ "b": { "only": 1 } }', ['b', 'only']), '{ "b": {} }');
  for (const none of [['c'], ['b', 'c'], ['a', 'x', 'c']]) assert.equal(withoutValue(text, none), text);
});

test('describe lists a JackPack\'s traits in its package.json and changes nothing else there', async () => {
  const folder = folderOf({ 'package.json': MANIFEST, 'index.js': FARMING });
  assert.deepEqual(await described(folder), { name: '@tom/farming', version: 1, card: { title: '@tom/farming', about: 'Fields to sow.', cover: null }, traits: LISTED });
  const text = readFileSync(join(folder, 'package.json'), 'utf8');
  assert.deepEqual(JSON.parse(text).jacklings, { traits: LISTED });
  assert.ok(text.startsWith(MANIFEST.slice(0, MANIFEST.indexOf('"traits"'))), 'the rest is written as it was');
  await described(folder);
  assert.equal(readFileSync(join(folder, 'package.json'), 'utf8'), text, 'described again, it stays');
  await assert.rejects(described(folderOf({ 'package.json': MANIFEST, 'index.js': 'export const none = 1;' })), /exports no trait/);
  await assert.rejects(described(folderOf({ 'package.json': MANIFEST.replace(/ {4}"description".*\n/, ''), 'index.js': FARMING })), /@tom\/farming: It says nothing of what it is/);
  const unlisted = folderOf({ 'package.json': MANIFEST.replace(', "traits": []', ''), 'index.js': FARMING });
  assert.deepEqual((await described(unlisted)).traits, LISTED);
  assert.deepEqual(JSON.parse(readFileSync(join(unlisted, 'package.json'), 'utf8')).jacklings, { traits: LISTED }, 'describe writes the list where there was none');
  await assert.rejects(described(folderOf({ 'package.json': MANIFEST.replace('"type": "module",', '"type": "module", "dependencies": { "fences": "github:tom/fences" },'), 'index.js': FARMING })),
    { message: 'A JackPack depends only on packages of the npm registry, by their version: @tom/farming wants fences as "github:tom/fences".' });
});

test('describe names the JackPacks a JackPack needs, of those its project names or writes; packed, it says them', async () => {
  const needs = { '@mia/wood': '*', '@types/node': '^26.0.0', '@tom/tools': '*' };
  const project = folderOf({
    'package.json': JSON.stringify({ name: 'mine', jacklings: { jackpacks: ['@mia/wood', '@mia/unused'] } }),
    'jackpacks/farming/package.json': JSON.stringify({ ...JSON.parse(MANIFEST), dependencies: needs }), 'jackpacks/farming/index.js': FARMING, 'jackpacks/tools/package.json': '{"name":"@tom/tools"}',
  });
  const folder = join(project, 'jackpacks', 'farming');
  assert.deepEqual((await described(folder)).jackpacks, ['@mia/wood', '@tom/tools'], 'a package of npm is none');
  assert.deepEqual(JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).jacklings.jackpacks, ['@mia/wood', '@tom/tools']);
  assert.deepEqual((await packedJackPack(folder)).held.jackpacks, ['@mia/wood', '@tom/tools']);
  for (const [named, why] of [[['@mia/other'], /names the JackPack @mia\/other, but does not depend on it/], [['wood'], /names its JackPacks under "jacklings"/]] as const)
    assert.throws(() => jackpackIn({ name: '@tom/farming', description: 'Fields.', jacklings: { traits: LISTED, jackpacks: named } }, () => null), why);
});

test('a JackPack written in a project builds under any scope: who publishes it is checked when they do', async () => {
  const project = folderOf({ 'package.json': JSON.stringify({ name: 'mine' }), 'jackpacks/farming/package.json': MANIFEST, 'jackpacks/farming/index.js': FARMING });
  assert.equal((await described(join(project, 'jackpacks', 'farming'))).name, '@tom/farming');
});

test('the same folder packs to the same bytes, whenever its files were written: a JackPack is known by its name, version and bytes', async () => {
  const fields = "import './fields/b.js';\nimport './fields/a.js';\n";
  const folder = folderOf({ 'package.json': MANIFEST, 'index.js': `${fields}${FARMING}`, 'fields/b.js': 'export {};', 'fields/a.js': 'export {};' });
  const first = await packedJackPack(folder);
  const later = new Date(Date.now() + 60_000);
  for (const file of ['index.js', 'fields/a.js', 'fields/b.js']) utimesSync(join(folder, file), later, later);
  assert.deepEqual((await packedJackPack(folder)).file, first.file);
});

/** One written in TypeScript, in two files, with what is nobody's business beside it. */
const FENCES = {
  'package.json': JSON.stringify({ name: '@mia/fences', description: 'Fences.', type: 'module', exports: './index.ts', private: true, scripts: { test: 'node --test' }, author: 'mia@example.com', jacklings: { title: 'Fences', traits: [], todo: 'gates' } }),
  'index.ts': `import { trait, type Option } from '@jacklings/stage';
import { HIGH } from './lib/high.ts';
// Mia: ask Tom whether this is right.
/** A fence one climbs. */
export const fence = trait.thing('fence', 'A fence.', ({ tall = false }: { tall?: Option<boolean> } = {}) => ({ what: 'block', look: { colour: tall ? HIGH : '#ffffff' } }));
`,
  'lib/high.ts': "export const HIGH = '#000000';\n",
  '.env': 'KEY=secret', 'fences.test.ts': 'throw new Error();', 'notes.md': 'gates next', 'lib/unused.ts': 'export const gate = 1;', 'tsconfig.json': '{ "compilerOptions": { "strict": true, "outDir": "elsewhere", "declarationDir": "elsewhere", "sourceMap": true, "types": ["nothing"] } }',
};
const linked = (folder: string): string => {
  mkdirSync(join(folder, 'node_modules'), { recursive: true });
  symlinkSync(join(import.meta.dirname, '..', '..', 'node_modules', '@jacklings'), join(folder, 'node_modules', '@jacklings'), 'junction');
  return folder;
};
const filesOf = async (file: Buffer) => new Map([...await packageFiles(new Blob([new Uint8Array(file)]))].map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]));

test('a JackPack carries what its users need, chosen: its code built, its types, its package.json, cover and licence; nothing else of its folder', async () => {
  const folder = linked(folderOf(FENCES)), { file } = await packedJackPack(folder, 2), files = await filesOf(file);
  assert.deepEqual([...files.keys()].sort(), ['dist/index.d.ts', 'dist/index.js', 'dist/lib/high.d.ts', 'dist/lib/high.js', 'package.json']);
  assert.deepEqual(JSON.parse(files.get('package.json')!), {
    name: '@mia/fences', version: '2.0.0', description: 'Fences.', type: 'module', exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } },
    jacklings: { title: 'Fences', traits: [{ kind: 'thing', name: 'fence', about: 'A fence.' }] },
  });
  assert.doesNotMatch(files.get('dist/index.js')!, /\/\/|\/\*|Option/, 'no comment and no type is in the code');
  assert.match(files.get('dist/index.d.ts')!, /A fence one climbs[^]*tall\?: Option<boolean>/, 'its types say what a trait takes, and what its author says of it');
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ ...JSON.parse(FENCES['package.json']) as object, exports: { '.': './index.ts', './high': './lib/high.ts' } }));
  assert.deepEqual((JSON.parse((await filesOf((await packedJackPack(folder)).file)).get('package.json')!) as { exports: object }).exports,
    { '.': { types: './dist/index.d.ts', default: './dist/index.js' }, './high': { types: './dist/lib/high.d.ts', default: './dist/lib/high.js' } }, 'one for each path a stage imports');
  assert.ok(!existsSync(join(folder, 'dist')) && !existsSync(join(folder, 'elsewhere')), 'nothing is built into its folder');
  assert.deepEqual((await carriedIn('jackpack', new Blob([new Uint8Array(file)]))).map(({ what, name }) => [what, name]),
    [['code', 'dist/index.js'], ['code', 'dist/lib/high.js'], ['types', 'dist/index.d.ts'], ['types', 'dist/lib/high.d.ts'], ['about', 'package.json']]);
});

test('a JackPack that cannot be built from its own files is not packed, saying why', async () => {
  const about = JSON.parse(FENCES['package.json']) as object, packing = (files: object) => packedJackPack(linked(folderOf({ ...FENCES, ...files })));
  await assert.rejects(packing({ 'index.ts': `${FENCES['index.ts']}const wrong: string = 3;\nexport { wrong };\n` }), /^Error: index\.ts:\d+:\d+: error TS2322/m);
  for (const exports of [undefined, { '.': { types: './dist/index.d.ts', default: './index.js' } }, { './*': './*.ts' }])
    await assert.rejects(packing({ 'package.json': JSON.stringify({ ...about, exports }), 'index.js': 'export const none = 1;' }), Error);
  await assert.rejects(packing({ 'lib/kept.js': "export const HIGH = '#000000';", 'lib/kept.d.ts': 'export declare const HIGH: string;', 'index.ts': FENCES['index.ts'].replace('./lib/high.ts', './lib/kept.js') }),
    { message: 'index.js needs ./lib/kept.js, which is not built with it: a JackPack is built from the .ts files of its own folder.' });
  const outside = linked(folderOf({ 'fences/package.json': FENCES['package.json'], 'fences/index.ts': FENCES['index.ts'].replace('./lib/', '../'), 'high.ts': FENCES['lib/high.ts'] }));
  await assert.rejects(packedJackPack(join(outside, 'fences')), /high\.[tj]s/, 'nor from a file beside its folder');
  await assert.rejects(packing({ 'package.json': JSON.stringify({ ...about, type: undefined }) }), /says "type": "module"/);
});

test('a JackPack packed brings the text of the licence it states; without the text it is not packed', async () => {
  const stating = (license: string, files: Record<string, string>) => folderOf({ 'package.json': JSON.stringify({ ...JSON.parse(MANIFEST), license }), 'index.js': FARMING, ...files });
  for (const [license, file] of [['MIT', 'LICENSE'], ['SEE LICENSE IN TERMS.md', 'TERMS.md']] as const) {
    const { card } = (await packedJackPack(stating(license, { [file]: 'Sow softly.' }))).held;
    assert.deepEqual([card.license, card.licenseText], [file === 'LICENSE' ? license : 'SEE LICENSE IN LICENSE', 'Sow softly.'], 'its text goes with it as LICENSE, whatever its file is called');
  }
  await assert.rejects(packedJackPack(stating('MIT', {})), /Its license is "MIT", but the text is missing: put it in a file called LICENSE beside it/);
  await assert.rejects(packedJackPack(stating('MIT', { license: 'Sow softly.' })), /called LICENSE beside it/, 'by its very name, as it is read anywhere');
});

test('a JackPack is packed as the version it is given, its cover among its files, and npm sees that version as <n>.0.0', async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), folder = folderOf({ 'package.json': MANIFEST, 'index.js': FARMING, 'cover.jpg': jpeg });
  const { name, held } = await packedJackPack(folder, 3);
  assert.deepEqual([name, held.version, held.card.cover], ['tom-farming-v3.jackpack', 3, coverOf(jpeg)]);
  assert.equal(JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).version, undefined, 'its folder keeps no version');
  await assert.rejects(packedJackPack(folder, 0), /A version is 1, 2, 3/);
});

test('pack lists the traits itself and runs no script of the package: a folder lent can hold anything', async () => {
  const folder = folderOf({ 'package.json': MANIFEST, 'index.js': FARMING });
  assert.deepEqual((await packedJackPack(folder)).held.traits, LISTED);
  assert.ok(!existsSync(join(folder, 'ran')), 'its prepack did not run');
});
