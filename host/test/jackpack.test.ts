// A `.jackpack`: a JackPack, an npm package that exports traits, read by its package.json without running any of it.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { coverOf } from '@jacklings/scene';
import { HAS_BIN, jackpackOf, NO_JACKPACK } from '../src/index.ts';
import { FARMING } from './fixtures.ts';

type Files = Record<string, string | Uint8Array> | [name: string, content: string | Uint8Array][];

/** A tar as npm packs it (`more`: what a header says beside it): a header of 512 bytes before each file, the file padded to 512. */
function tarOf(files: Files, more?: (header: Uint8Array, name: string) => void): Uint8Array<ArrayBuffer> {
  const blocks = (Array.isArray(files) ? files : Object.entries(files)).flatMap(([name, text]) => {
    const body = typeof text === 'string' ? new TextEncoder().encode(text) : text, header = new Uint8Array(512);
    header.set(new TextEncoder().encode(name), 0);
    header.set(new TextEncoder().encode(`${body.length.toString(8).padStart(11, '0')}\0`), 124);
    header.set(new TextEncoder().encode('0'), 156);
    header.set(new TextEncoder().encode('ustar\x0000'), 257);
    more?.(header, name);
    header.set(new TextEncoder().encode(`${header.reduce((sum, byte, at) => sum + (at >= 148 && at < 156 ? 32 : byte), 0).toString(8).padStart(6, '0')}\0 `), 148);
    const padded = new Uint8Array(Math.ceil(body.length / 512) * 512);
    padded.set(body);
    return [header, padded];
  });
  const tar = new Uint8Array(blocks.reduce((sum, block) => sum + block.length, 1024));
  blocks.reduce((at, block) => (tar.set(block, at), at + block.length), 0);
  return tar;
}

const gzipped = (tar: Uint8Array<ArrayBuffer>): Promise<Blob> => new Response(new Blob([tar]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
const fileOf = (files: Files, more?: Parameters<typeof tarOf>[1]): Promise<Blob> => gzipped(tarOf(files, more));
const about = (traits: unknown, more: object = {}) => JSON.stringify({ name: '@tom/farming', version: '2.0.0', description: 'Fields, and what to sow.', jacklings: { traits }, ...more });

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const POINTS = ['Fields to plough.', 'Seeds to sow.', 'And a harvest, if it rains.'];

test('a .jackpack says its package, its version, its card and the traits it lists, each with what it is for', async () => {
  const file = await fileOf({ 'package/dist/index.js': 'export const field = {};', 'package/package.json': about(FARMING) });
  assert.deepEqual(await jackpackOf(file), { name: '@tom/farming', version: 2, card: { title: '@tom/farming', about: 'Fields, and what to sow.', cover: null }, traits: FARMING });
  const carded = await fileOf({ 'package/package.json': about(FARMING, { jacklings: { title: 'Farming', points: POINTS, traits: FARMING } }), 'package/cover.jpg': JPEG });
  assert.deepEqual((await jackpackOf(carded)).card, { title: 'Farming', about: 'Fields, and what to sow.', points: POINTS, cover: coverOf(JPEG) });
  const alpha = await fileOf({ 'package/package.json': about(FARMING, { jacklings: { alpha: true, traits: FARMING } }) });
  assert.equal((await jackpackOf(alpha)).card.alpha, true);
});

test('a JackPack whose card is none is refused, saying why: no description, points too many or too long, an alpha that is not true, a cover that is no JPEG', async () => {
  for (const [more, why] of [[{ description: undefined }, /says nothing of what it is/], [{ description: ' ' }, /says nothing of what it is/],
                             [{ jacklings: { points: ['One.'], traits: FARMING } }, /points are 3 to 4 lines/], [{ jacklings: { alpha: 'yes', traits: FARMING } }, /alpha is true, or left out/]] as const)
    await assert.rejects(jackpackOf(await fileOf({ 'package/package.json': about(FARMING, more) })), { message: why });
  await assert.rejects(jackpackOf(await fileOf({ 'package/package.json': about(FARMING), 'package/cover.jpg': 'GIF89a' })), { message: /cover\.jpg is no JPEG/ });
});

test('a JackPack states its licence in npm\'s own field, its text beside its package.json; UNLICENSED, or a licence without its text, is none stated', async () => {
  const cardWith = async (license: unknown, files: Record<string, string> = {}) => {
    const { license: stated, licenseText } = (await jackpackOf(await fileOf({ 'package/package.json': about(FARMING, { license }), ...files }))).card;
    return [stated, licenseText];
  };
  assert.deepEqual(await cardWith('MIT', { 'package/LICENSE': 'Do.' }), ['MIT', 'Do.']);
  assert.deepEqual(await cardWith('SEE LICENSE IN LICENSE', { 'package/LICENSE': 'Sow softly.' }), ['SEE LICENSE IN LICENSE', 'Sow softly.']);
  for (const license of ['UNLICENSED', undefined, 'MIT', 'the MIT licence', { type: 'MIT' }]) assert.deepEqual(await cardWith(license), [undefined, undefined], 'packed before its text had to be with it, it is read still');
  assert.deepEqual(await cardWith('UNLICENSED', { 'package/LICENSE': 'None.' }), [undefined, undefined]);
});

test('what is no JackPack is refused: no package.json, no trait, a trait of no kind, no name or not saying what it is for, or no tar at all', async () => {
  const [sow] = FARMING as [object];
  for (const file of [
    await fileOf({ 'package/dist/index.js': '' }),
    await fileOf({ 'package/package.json': about([]) }),
    await fileOf({ 'package/package.json': about([{ ...sow, name: 3 }]) }),
    await fileOf({ 'package/package.json': about([{ ...sow, name: '' }]) }),
    await fileOf({ 'package/package.json': about([{ ...sow, kind: 'tool' }]) }),
    await fileOf({ 'package/package.json': about([{ ...sow, about: '' }]) }),
    await fileOf({ 'package/package.json': JSON.stringify({ name: '@tom/farming', version: '2.0.0', description: 'Fields.', jacklings: FARMING }) }),
    new Blob(['nothing']),
  ]) await assert.rejects(jackpackOf(file), { message: NO_JACKPACK });
});

test('a JackPack that lists a trait twice is refused, saying which', async () => {
  await assert.rejects(jackpackOf(await fileOf({ 'package/package.json': about([...FARMING, { ...FARMING[0], about: 'Sow again.' }]) })), { message: 'This JackPack lists the verb "sow" twice.' });
});

test('a package is named and numbered as npm wants it, so that nothing it says reaches outside where it is kept', async () => {
  for (const more of [{ name: '../../farming' }, { name: '@tom/../farming' }, { name: '.farming' }, { name: 'Farming' }, { version: '1.2' }, { version: '1.2.0' }, { version: '0.0.0' }, { version: '../1.0.0' }, { version: 1 }]) {
    const file = await fileOf({ 'package/package.json': about(FARMING, more) });
    await assert.rejects(jackpackOf(file), { message: NO_JACKPACK }, JSON.stringify(more));
  }
});

test('a JackPack that brings a command is refused', async () => {
  for (const bin of ['cli.js', { jacklings: 'cli.js' }])
    await assert.rejects(jackpackOf(await fileOf({ 'package/package.json': about(FARMING, { bin }) })), { message: HAS_BIN });
});

test('only what the packer writes is read: no other file, no text for an AI tool, and nothing in package.json that npm would act on', async () => {
  const card = { 'package/package.json': about(FARMING) };
  for (const path of ['package/AGENTS.md', 'package/dist/CLAUDE.md', 'package/README.md', 'package/.npmrc', 'package/index.ts', 'package/dist/run.sh', 'package/dist/.claude/settings.json', 'package/dist/../../x.js',
                      'package/dist//x.js', 'package/dist/package.json', 'package/dist/node_modules/x/index.js', 'package/binding.gyp', 'other/dist/x.js', '/dist/x.js', 'dist/x.js', 'package/dist/x\u202e.js'])
    await assert.rejects(jackpackOf(await fileOf({ ...card, [path]: '{}' })), /not as `jacklings pack` makes one: it holds/, path);
  for (const more of [{ scripts: { postinstall: 'x' } }, { bundleDependencies: ['x'] }, { optionalDependencies: {} }, { overrides: {} }, { main: 'x.js' }, { gypfile: true }])
    await assert.rejects(jackpackOf(await fileOf({ 'package/package.json': about(FARMING, more) })), { message: `This JackPack is not as \`jacklings pack\` makes one: its package.json says "${Object.keys(more)[0]}". Its author packs it again.` });
});

test('a file is read as npm reads it, or not at all: plain files with plain headers, each once, nothing after them', async () => {
  const card: [string, string] = ['package/package.json', about(FARMING)], code: [string, string] = ['package/dist/index.js', 'export {};'];
  const put = (at: number, text: string) => (header: Uint8Array, name: string) => { if (name === code[0]) header.set(new TextEncoder().encode(text), at); };
  assert.equal((await jackpackOf(await fileOf([card, code]))).version, 2);
  const longer = `6 path=package/package.json\n`;
  for (const [why, file] of [
    ['a header that renames the next file', fileOf([card, ['package/dist/pax.js', longer], code], (header, name) => { if (name.endsWith('pax.js')) header[156] = 'x'.charCodeAt(0); })],
    ...[...'123456gLKNSVx\0'].map(type => [`the type ${JSON.stringify(type)}`, fileOf([card, code], put(156, type))] as const),
    ['a link', fileOf([card, code], put(157, '/etc/passwd'))], ['a header of another kind of tar', fileOf([card, code], put(257, 'ustar  \0'))],
    ['a size not in octal', fileOf([card, code], put(124, '0x00000000a'))], ['more after its name', fileOf([card, code], put(60, 'x'))], ['a longer prefix', fileOf([card, code], put(480, 'x'))],
    ['a file twice', fileOf([card, code, card])], ['a file twice where case is none', fileOf([card, code, ['package/dist/Index.js', '']])],
    ['more after the end', gzipped(new Uint8Array([...tarOf([card, code]), ...tarOf([card])]))],
  ] as const) await assert.rejects(jackpackOf(await file), /not as `jacklings pack` makes one/, why);
  const cut = tarOf([card, code]);
  for (const file of [cut.slice(0, 700), cut.slice(0, -1024), cut.map((byte, at) => (at === 0 ? byte + 1 : byte))]) await assert.rejects(jackpackOf(await gzipped(file)), { message: NO_JACKPACK });
});

test('a file that unpacks to too much is refused as it unpacks', async () => {
  const file = await fileOf({ 'package/package.json': about(FARMING), 'package/dist/big.js': ' '.repeat(60_000_000) });
  assert.ok(file.size < 1_000_000);
  await assert.rejects(jackpackOf(file), { message: 'This file is too big.' });
});
