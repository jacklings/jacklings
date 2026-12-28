// A stage or a lens built: its manifest, read from what it holds, and its file. And what every stage has.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { COVER_BYTES, recordHash, sha256, type Layer, type Shown } from '@jacklings/scene';
import { API, POINTS, authorProblem, cardIn, cardOf, circleProblem, BUILT_IN_PACK, LOCAL, NOT_BUILT, buildOf, described, inOrder, keptOf, lensProblem, entrySource, fitted, forLens, guest, holdsNothing, hostEnd, manifestOf, problems, sameButVersion, toFile, fromFile, usual, type Built, type Finished, type Manifest, type Module, type Settings } from '../src/index.ts';
import { BELFRY_TRAITS, FARMING, belfry, field, maker, plough, sow, turning } from './fixtures.ts';

const held = (exports: Record<string, unknown>, imported: Module[] = []) => {
  const end = hostEnd();
  return end.open(guest(exports, imported, end.receive));
};
const known = { id: 'mia/belfry', version: 3, sdk: '0.2.0', packs: [{ name: '@tom/farming', version: 2 }, { name: '@tom/tools', version: 1 }] };
const JPEG = 'data:image/jpeg;base64,/9j/2Q==';

test('a manifest says what is built: its stage with the usual roles and verbs, its JackPacks, the traits it has, each with its package; the looks and the text of its card go beside it', () => {
  const { manifest, looks, card } = manifestOf(held({ default: belfry }, [['@tom/farming', { field, sow }], ['@tom/tools', { plough }], ['@jacklings/stage', {}]]), known);
  assert.deepEqual({ ...manifest, stage: undefined }, { ...known, api: API, stage: undefined, traits: BELFRY_TRAITS });
  assert.deepEqual(looks, belfry.looks({ bells: 1 }));
  assert.deepEqual(card, { title: 'Belfry', about: belfry.about, teaser: 'Who wins?' });
  assert.deepEqual(['looks', 'title', 'about', 'teaser', 'points'].filter(key => key in manifest.stage!), [], 'what is its card is in its card only');
  assert.deepEqual([manifest.stage!.rules, manifest.stage!.ends], [belfry.rules, belfry.ends]);
  assert.deepEqual(manifest.stage!.roles.ringer, { title: 'Ringer', least: 1, most: 4 });
  assert.deepEqual([manifest.stage!.verbs.knock, manifest.stage!.verbs.roll], [{ about: 'Knock, and wait until someone opens.' }, { about: 'Roll the die, unseen.', secret: true }]);
  assert.deepEqual(manifestOf(held({ default: turning }), { ...known, id: 'mia/turning', packs: [] }),
    { manifest: { ...known, id: 'mia/turning', api: API, packs: [], traits: [], lens: { uses: [], makes: ['words', 'table'] } }, looks: null, card: { title: turning.title, about: turning.about } });
  for (const kinds of [{ makes: [] }, { uses: ['film'], makes: ['film'] }]) assert.throws(() => manifestOf(held({ default: { ...turning, ...kinds } }), { ...known, id: 'mia/turning', packs: [] }), /A lens/);
});

test('a stage or a lens says what it is in a few short points, in its card; other points are refused, built or read from a file', async () => {
  const points = ['Bells in a tower.', 'Ringers ring them.', 'The loudest wins.'];
  assert.deepEqual(manifestOf(held({ default: { ...belfry, points } }), known).card.points, points);
  assert.deepEqual(manifestOf(held({ default: { ...turning, points } }), known).card.points, points);
  const { manifest, card } = manifestOf(held({ default: { ...belfry, points } }), known);
  const file = async (given: Built['card']) => fromFile(await toFile({ manifest, rules: 'start({});', looks: null, preview: null, card: given }));
  assert.deepEqual((await file({ ...card, cover: JPEG })).card, { ...card, cover: JPEG });
  for (const wrong of [{ ...card, points: points.slice(0, 2), cover: null }, { ...card, title: '', cover: null }, { ...card, cover: 'data:image/png;base64,iVBO' }])
    await assert.rejects(file(wrong), { message: NOT_BUILT }, 'a file is read by the same rule');
  for (const wrong of [points.slice(0, 2), [...points, 'One more.', 'And another.'], [...points.slice(0, 2), 'x'.repeat(POINTS.characters + 1)], [...points.slice(0, 2), ' ']])
    assert.throws(() => manifestOf(held({ default: { ...belfry, points: wrong } }), known), { message: `Its points are ${POINTS.least} to ${POINTS.most} lines of at most ${POINTS.characters} characters each.` });
  assert.throws(() => manifestOf(held({ default: { ...belfry, about: ' ' } }), known), /about is one paragraph/);
});

test('a card is made of its text and the bytes of its cover, a JPEG of at most 2 MB, and read by the same rule', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const none = () => null, coverOnly = (bytes: Uint8Array) => (file: string) => (file === 'cover.jpg' ? bytes : null);
  assert.deepEqual(cardOf({ title: 'Belfry', about: 'Bells.' }, coverOnly(jpeg)), { title: 'Belfry', about: 'Bells.', cover: JPEG });
  assert.deepEqual(cardIn({ title: 'Belfry', about: 'Bells.', cover: JPEG }), { title: 'Belfry', about: 'Bells.', cover: JPEG });
  assert.throws(() => cardOf({ title: 'Belfry', about: 'Bells.' }, coverOnly(new Uint8Array([0x89, 0x50]))), /cover\.jpg is no JPEG of at most 2 MB/);
  assert.throws(() => cardOf({ title: 'Belfry', about: 'Bells.' }, coverOnly(new Uint8Array(COVER_BYTES + 1).fill(0xff))), /no JPEG of at most 2 MB/);
  assert.throws(() => cardIn({ title: 'Belfry', about: 'Bells.' }), /no JPEG/, 'a file says null for no cover');
  assert.deepEqual(cardOf({ title: 'Belfry', about: 'Bells.', teaser: 'Who rings the bell first?' }, none), { title: 'Belfry', about: 'Bells.', teaser: 'Who rings the bell first?', cover: null });
  for (const teaser of ['', 'One two three four five six seven eight nine ten eleven?', 'Who rings?\nWho runs?', 3])
    assert.throws(() => cardOf({ title: 'Belfry', about: 'Bells.', teaser }, none), /Its teaser is one short line of at most 10 words\./);
});

test('a card states its licence and brings its text from the file beside it: LICENSE, or the one it names', () => {
  const belfryCard = { title: 'Belfry', about: 'Bells.' }, beside = (files: Record<string, string>) => (file: string) => (file in files ? new TextEncoder().encode(files[file]) : null);
  assert.deepEqual(cardOf({ ...belfryCard, license: 'MIT' }, beside({ LICENSE: 'Do.' })), { ...belfryCard, license: 'MIT', licenseText: 'Do.', cover: null });
  assert.deepEqual(cardOf({ ...belfryCard, license: 'SEE LICENSE IN TERMS.md' }, beside({ 'TERMS.md': 'Ring softly.' })).licenseText, 'Ring softly.');
  assert.deepEqual(cardOf(belfryCard, beside({})), { ...belfryCard, cover: null }, 'none stated is none');
  for (const [license, files, why] of [
    ['MIT', {}, 'Its license is "MIT", but the text is missing: put it in a file called LICENSE beside it, so that it travels along.'],
    ['SEE LICENSE IN TERMS.md', { LICENSE: 'Do.' }, 'Its license is "SEE LICENSE IN TERMS.md", but the text is missing: put it in a file called TERMS.md beside it, so that it travels along.'],
    ['MIT', { LICENSE: ' ' }, 'Its LICENSE is empty, or longer than 100000 characters: it holds the text of its licence.'],
    [undefined, { LICENSE: 'Do.' }, 'There is a LICENSE beside it, but it states no license: name it, e.g. license: "MIT", or take the file away.'],
  ] as const) assert.throws(() => cardOf({ ...belfryCard, license }, beside(files as unknown as Record<string, string>)), { message: why });
  for (const license of ['', 'the MIT licence', 'MIT OR Apache-2.0', 'SEE LICENSE IN ../secret', 'SEE LICENSE IN', true])
    assert.throws(() => cardOf({ ...belfryCard, license }, beside({ LICENSE: 'Do.' })), /^Error: Its license is one SPDX identifier, e\.g\. "MIT", or "SEE LICENSE IN <file>"/, String(license));
  for (const wrong of [{ license: 'MIT' }, { licenseText: 'Do.' }]) assert.throws(() => cardIn({ ...belfryCard, ...wrong, cover: null }), /belong together/);
});

test('a stage or a lens as a file is the same read from it, and what is neither is not', async () => {
  const { manifest, looks, card } = manifestOf(held({ default: belfry }), known);
  const stage: Built = { manifest, rules: 'start({});', looks, preview: { blocks: [], things: [{ what: 'bell', id: 'bell', at: [5, 2, 0] }] }, card: { ...card, cover: null } };
  const made = manifestOf(held({ default: turning }), known), lens: Built = { ...made, rules: 'start({});', preview: null, card: { ...made.card, cover: JPEG } };
  assert.deepEqual(await fromFile(await toFile(stage)), JSON.parse(JSON.stringify(stage)));
  assert.deepEqual(await fromFile(await toFile(lens)), JSON.parse(JSON.stringify(lens)));
  const gzip = (text: string) => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  const first = async (built: Built) => JSON.parse((await new Response((await toFile(built)).stream().pipeThrough(new DecompressionStream('gzip'))).text()));
  assert.deepEqual([Object.keys(await first(stage))[0], Object.keys(await first(lens))[0]], ['jackstage', 'jacklens']);
  assert.equal((await first(stage)).jackstage, 3, 'FILE');
  await assert.rejects(fromFile(new Blob(['not gzip at all'])), new RegExp(NOT_BUILT));
  await assert.rejects(fromFile(await gzip(JSON.stringify({ jacklens: 2, ...stage }))), /This is no stage and no lens/);
  await assert.rejects(fromFile(await gzip(JSON.stringify({ jackstage: 2, manifest }))), /This is no stage and no lens/);
  await assert.rejects(fromFile(await gzip(JSON.stringify({ jackstage: 2, ...stage }))), /This is no stage and no lens/, 'a file of another FILE');
  await assert.rejects(fromFile(await gzip(JSON.stringify({ jackstage: 2, ...stage, manifest: { ...manifest, api: 1 } }))), new RegExp(`stage for host interface 1: this one is ${API}`));
  await assert.rejects(fromFile(await toFile(stage), 100), /This file is too big/);
  const withTraits = (packs: unknown, traits: unknown, version: unknown = 3) => ({ ...stage, manifest: { ...manifest, version, packs, traits } as never });
  const farming = { name: '@tom/farming', version: 2 }, sow = { kind: 'verb', name: 'sow', about: 'Sow.' };
  assert.ok(await fromFile(await toFile(withTraits([farming], [{ ...sow, pack: '@tom/farming' }, { kind: 'verb', name: 'wait', about: 'Wait.', pack: BUILT_IN_PACK }, { kind: 'thing', name: 'bell', about: 'A bell.' }]))));
  for (const [packs, traits, version] of [[undefined, []], [['@tom/farming'], []], [[{ ...farming, name: '../farming' }], []], [[{ ...farming, version: '2.0.0' }], []], [[{ ...farming, version: 0 }], []], [[], [{ ...sow, pack: '@tom/farming' }]], [[], [{ ...sow, pack: '@jacklings/lens' }]], [[], [{ ...sow, pack: '@jacklings/looks' }]],
    [[], [{ ...sow, kind: 'tool' }]], [[], [{ ...sow, name: '' }]], [[], [{ kind: 'verb', name: 'sow' }]], [[], [], '3'], [[], [], 1.5]])
    await assert.rejects(fromFile(await toFile(withTraits(packs, traits, version))), { message: NOT_BUILT }, JSON.stringify([packs, traits, version]));
});

test('two built things are the same apart from their version, read from their files too; a changed rule, title or cover is not the same', async () => {
  const { manifest, looks, card } = manifestOf(held({ default: belfry }), known);
  const one: Built = { manifest, rules: 'start({});', looks, preview: null, card: { ...card, cover: null } }, read = async (built: Built) => fromFile(await toFile(built));
  assert.ok(sameButVersion(one, { ...one, manifest: { ...manifest, version: manifest.version + 1 } }));
  assert.ok(sameButVersion(await read(one), { ...one, manifest: { ...manifest, version: manifest.version + 1 } }), 'read from its file');
  assert.ok(!sameButVersion(one, { ...one, rules: 'start({ });' }));
  assert.ok(!sameButVersion(one, { ...one, card: { ...one.card, title: 'Another belfry' } }));
  assert.ok(!sameButVersion(one, { ...one, card: { ...one.card, cover: JPEG } }));
});

test('a file of another host interface says so', async () => {
  const { manifest, looks } = manifestOf(held({ default: belfry }), known);
  const old = { jackstage: 1, manifest: { ...manifest, api: API - 1 }, rules: 'start({});', looks };
  await assert.rejects(fromFile(await new Response(new Blob([JSON.stringify(old)]).stream().pipeThrough(new CompressionStream('gzip'))).blob()),
    { message: `A stage for host interface ${API - 1}: this one is ${API}.` });
});

test('a build is known by its rules, and its entry starts what it holds', () => {
  assert.equal(buildOf({ rules: 'start({});' }), sha256('start({});'));
  assert.equal(entrySource('./stage.ts', [['@tom/farming', '@tom/farming'], ['@tom/farming/tools', '@tom/farming']]),
    'import * as held from "./stage.ts";\nimport * as imported0 from "@tom/farming";\nimport * as imported1 from "@tom/farming/tools";\nimport { start } from \'@jacklings/host/guest\';\nstart(held, [["@tom/farming", imported0], ["@tom/farming", imported1]]);\n');
});

test('an answer fits its shape or does not: texts, numbers, lists, parts, and parts that may be missing', () => {
  const shape = { points: [{ step: 'number', 'why?': 'text' }], sure: 'switch' } as const;
  const whole = { points: [{ step: 1, why: 'so' }, { step: 2 }], sure: true, more: 'kept' };
  assert.deepEqual(fitted(shape, whole), whole);
  assert.deepEqual(fitted(shape, { points: [], sure: false }), { points: [], sure: false });
  for (const not of [null, 'text', { points: [{ step: '1' }], sure: true }, { points: [{ why: 'so' }], sure: true }, { points: {}, sure: true }, { points: [], sure: 'yes' }, { points: [{ step: NaN }], sure: true },
                     { points: [{ step: 1, why: 7 }], sure: true }, { points: [{ step: null }], sure: true }])
    assert.equal(fitted(shape, not), undefined, JSON.stringify(not));
  assert.deepEqual([fitted('text', ''), fitted('text', 1), fitted(['number'], [1, 2]), fitted(['number'], [1, 'x']), fitted('anything', null)], ['', undefined, [1, 2], undefined, null]);
});

test('a part that may be missing and is null is a missing part, not a wrong answer', () => {
  const shape = { name: 'text', 'teaser?': 'text', 'seen?': [{ step: 'number', 'why?': 'text' }], 'more?': 'anything' } as const;
  assert.deepEqual(fitted(shape, { name: 'One voice', teaser: null, seen: null, more: null }), { name: 'One voice' });
  assert.deepEqual(fitted(shape, { name: 'One voice', seen: [{ step: 1, why: null }] }), { name: 'One voice', seen: [{ step: 1 }] });
  assert.equal(fitted(shape, { name: null }), undefined, 'a part that must be there is not there as null');
});

test('a lens is given of a scene what it may read, where minds summarised, and of the kinds it uses what other lenses made of this record, the first made first: not its own, not what the scene cost', () => {
  const record = [{ t: 0 as const, type: 'start' as const, stage: 'belfry', settings: {}, cast: [], saving: 'medium' as const, minutes: 60, phases: [{ kind: 'play', most: 300 }], seed: 7, began: 0, blocks: [], things: [] }];
  const layer = (lens: string, at: number, shows: Layer['shows'], of = recordHash(record)): Layer => ({ lens, title: lens, build: '', of, made: { at, ...at > 1 && { model: 'some/model' } }, shows });
  const scene = { about: { id: 'k7pm2xq9fte', state: 'done' as const, ended: { why: 'time', by: 'time' as const } }, jacklings: [], looks: belfry.looks({}), record,
                  stage: { card: { title: 'Belfry', about: 'A test.', teaser: 'Who wins?' }, rules: [], ends: '', settings: {}, roles: {} },
                  layers: [layer('a/late', 3, { words: { name: 'Later' } }), layer('a/first', 1, { words: { name: 'First' }, marks: [] }), layer('a/self', 2, { words: { name: 'Own' } }), layer('a/old', 0, { words: { name: 'Old' } }, 'another')],
                  cover: 'data:image/jpeg;base64,/9j/2Q==', usage: { 1: { input: 9, cached: 0, output: 3, compacted: [0] } }, format: 7 } satisfies Finished & Record<string, unknown>;
  const { layers: _, cover: __, usage: ___, format: ____, ...rest } = scene;
  assert.deepEqual(forLens(scene, { id: 'a/self', uses: ['words', 'film'] }), { ...rest, compacted: { 0: [1] }, uses: {
    words: [{ lens: 'a/first', title: 'a/first', made: { name: 'First' } }, { lens: 'a/late', title: 'a/late', model: 'some/model', made: { name: 'Later' } }], film: [] } });
  assert.deepEqual(forLens(scene, { id: 'a/self', uses: [] }).uses, {});
});

test('a lens makes some kinds and uses others, never what it makes itself; it keeps only what it says it makes', () => {
  assert.equal(lensProblem({ uses: ['words'], makes: ['film', 'gists'] }), null);
  assert.equal(lensProblem({ uses: [], makes: [] }), 'A lens says what it makes: one or more kinds of what a layer shows.');
  assert.equal(lensProblem({ uses: [], makes: ['pictures'] }), 'A lens says what it makes: one or more kinds of what a layer shows.');
  assert.equal(lensProblem({ uses: ['words', 'words'], makes: ['film'] }), 'What a lens uses are kinds of what a layer shows, each once.');
  assert.equal(lensProblem({ uses: ['film'], makes: ['film'] }), 'A lens does not use what it makes itself: film.');
  assert.deepEqual(keptOf({ makes: ['words'] }, { words: { name: 'A' }, film: { shots: [] } }), { words: { name: 'A' } });
});

test('lenses run makers first: every maker of a kind before every lens that uses it; a circle is named, and run as given', () => {
  const lens = (id: string, uses: Shown[], makes: Shown[]) => ({ id, uses, makes });
  const film = lens('film', ['words', 'behaviours'], ['film']), review = lens('review', [], ['words', 'marks']), behaviours = lens('behaviours', ['words'], ['behaviours', 'marks']), count = lens('count', [], ['table']);
  assert.deepEqual(inOrder([film, behaviours, count, review]).map(one => one.id), ['count', 'review', 'behaviours', 'film']);
  assert.equal(circleProblem([film, behaviours, count, review]), null);
  const back = lens('back', ['film'], ['words']);
  assert.equal(circleProblem([film, behaviours, count, review, back]), 'These lenses use what each other makes, round in a circle: film, behaviours, back.');
  assert.deepEqual(inOrder([film, back, count]).map(one => one.id), ['count', 'film', 'back']);
});

test('what exports no stage and no lens by default holds nothing; a JackPack lists the traits it exports that no package it imports exports', () => {
  assert.deepEqual([held({ helper: () => 1 }), held({ default: turning }), held({ field }), held({ default: belfry })].map(holdsNothing), [true, false, true, false]);
  assert.deepEqual(described({ field, sow, plough, helper: () => 1 }, [['@tom/tools', { plough }]]).jackpack, FARMING);
  assert.throws(() => described({ field, sow, again: maker('verb', 'sow', 'Sow again.') }, []), /Two traits are the verb "sow"/);
});

test('a stage has its usual settings, and only those it declares', () => {
  const settings = { size: { type: 'choice', title: 'Size', usual: 'small', options: ['small', 'large'] }, kinds: { type: 'choices', title: 'Kinds', usual: ['a'], options: ['a', 'b'] } } satisfies Settings;
  const chosen = usual(settings);
  assert.deepEqual(chosen, { size: 'small', kinds: ['a'] });
  assert.notEqual(chosen.kinds, settings.kinds.usual);
});

test('names given in the params are each one name, not empty, not too long, no more than the actor has jacklings and none twice in the scene', () => {
  const roles = { frog: { title: 'Frog', least: 1, most: 8 } }, actor = (count: number, names: string[]) => ({ role: 'frog', count, names });
  const found = problems({ settings: {}, roles, minutes: { usual: 10, least: 1 } }, { settings: {}, cast: [actor(1, ['Mia', 'Ben']), actor(3, ['', 'x'.repeat(41), 'Mia'])] });
  assert.deepEqual(found.map(({ text, actor: at }) => [at, text.split(':')[0]]), [
    [0, 'Has 2 names for 1 jacklings.'], [1, 'Has an empty name.'], [1, `Has the name "${'x'.repeat(40)}…"`], [1, 'Has the name "Mia", which another jackling has already.']]);
  assert.deepEqual(problems({ settings: {}, roles, minutes: { usual: 10, least: 1 } }, { settings: {}, cast: [actor(2, ['Mia'])] }), []);
});

test('an author is called in small letters, digits and hyphens, and is not local', () => {
  for (const author of ['mia', 'tom-2', 'jacklings']) assert.equal(authorProblem(author), null, author);
  for (const author of [LOCAL, 'Mia', 'mia/x', '', 'mia tom', 7, null]) assert.equal(authorProblem(author), 'An author is called in small letters, digits and hyphens, and not "local".', String(author));
});
