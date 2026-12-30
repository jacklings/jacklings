// The .jacky file: a scene packed and unpacked, and what a file may not be.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { NO_LOOKS, lookOf } from '@jacklings/looks';
import { STAGE, jackling, figuresOf, sectioned, startOf, take, thingsAfter, type Line, type ThingState, type Things } from '@jacklings/record';
import { EMPTY_STAGE, FORMAT, NO_SCENE, jacklingLook, memberOf, pack, recordHash, recordIn, sha256, unpack, checkedBundle, filmed, reel, OLDEST, STEPS, type Bundle, type Member, type StageShown } from '../src/index.ts';

const lines: Line[] = [
  { type: 'start', t: 0, stage: 'orchard', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 300 }], seed: 7, began: 0, blocks: [], things: [{ what: 'block', kind: 'grass', at: [0, 0, 0] }] },
  { t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } },
  { t: 1, type: 'enter', thing: { ...jackling(1), at: [0, 0, 1], status: 'alive' } },
  { t: 1, type: 'think', who: 1, text: 'If I build the tower at the corner now, the others will see it and come over to help me.' },
];
const bundle: Bundle = {
  format: FORMAT, jacklings: [], record: lines, cover: null, usage: { 1: { input: 5, cached: 1, output: 2 } },
  about: { id: 'k7pm2xq9fte', state: 'done', ended: { why: 'Time is up.', by: 'time' } },
  stage: { card: { title: 'Orchard', about: 'A test.', teaser: 'Who wins?' }, rules: [], ends: '', settings: {}, roles: {} },
  looks: { ...NO_LOOKS, blocks: { grass: { colour: '#5a8f3c' } } },
  layers: [{ lens: 'mia/turning-points', title: 'Turning points', build: 'b1', of: recordHash(lines), made: { at: 5 }, shows: { marks: [{ steps: [3], text: 'Here.' }] } }],
};
const LAMP = { parts: [{ size: [4, 8, 4], at: [0, 0, 0] }] };
const gzip = (text: string) => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
const head = (more: object = {}) => JSON.stringify({ jacky: 2, ...bundle, record: undefined, ...more });

test('a scene packed as a file is the same scene unpacked', async () => {
  assert.deepEqual(await unpack(await pack(bundle)), bundle);
});

test('a file is lines: the scene first, then its record, a line a line', async () => {
  const rows = (await new Response((await pack(bundle)).stream().pipeThrough(new DecompressionStream('gzip'))).text()).trimEnd().split('\n');
  assert.equal(rows.length, 1 + lines.length);
  assert.deepEqual([JSON.parse(rows[0]!).jacky, JSON.parse(rows[0]!).format, 'record' in JSON.parse(rows[0]!)], [2, FORMAT, false]);
  assert.deepEqual(rows.slice(1).map(row => JSON.parse(row)), lines);
  assert.equal(recordHash(lines), sha256(rows.slice(1).join('\n')), 'a record has the hash of its lines as its file holds them');
});

test('what is no scene is not unpacked', async () => {
  await assert.rejects(unpack(new Blob(['not gzip at all'])), /This is no scene/);
  await assert.rejects(unpack(await gzip('')), /This is no scene/);
  await assert.rejects(unpack(await gzip('{"jacky": 2, "format": 7}\n')), /This is no scene/);
  await assert.rejects(unpack(await gzip('{"jacky": 9}\n')), /version 9/);
  await assert.rejects(unpack(await gzip(head().slice(0, -9))), /This is no scene/);
  await assert.rejects(unpack(await gzip(`${head()}\n[1, 2]\n`)), /This is no scene/);
  await assert.rejects(unpack(await pack(bundle), 100), /This scene is too big/);
});

test('a record cut off in the middle of a line is read up to its last whole one; a broken line before that is none of a scene', async () => {
  const whole = lines.map(line => JSON.stringify(line)), cut = whole.at(-1)!.slice(0, -5);
  const text = (...rows: string[]) => [...whole.slice(0, -1), ...rows].join('\n');
  assert.deepEqual((await unpack(await gzip(`${head()}\n${text(cut)}`))).record, lines.slice(0, -1));
  assert.deepEqual((await unpack(await gzip(`${head()}\n${text(whole.at(-1)!)}`))).record, lines, 'one that lacks only its end is whole');
  await assert.rejects(unpack(await gzip(`${head()}\n${text(cut, '')}`)), /This is no scene/);
  assert.deepEqual([recordIn(text(cut)), recordIn(text('\0\0\0')), recordIn(text(whole.at(-1)!, '')), recordIn(cut), recordIn('')], [lines.slice(0, -1), lines.slice(0, -1), lines, [], []]);
  assert.throws(() => recordIn(text(cut, whole.at(-1)!)));
});

test('a scene of a format to come, or older than the oldest one known, is refused, and so is one whose record is not sound: with the line and what is wrong with it', async () => {
  assert.throws(() => checkedBundle({ ...bundle, format: FORMAT + 1 }), new RegExp(`A scene in format ${FORMAT + 1}: this player knows formats ${OLDEST} to ${FORMAT}\\.`));
  assert.throws(() => checkedBundle({ ...bundle, format: OLDEST - 1 }), new RegExp(`A scene in format ${OLDEST - 1}: this player knows formats ${OLDEST} to ${FORMAT}\\.`));
  assert.throws(() => checkedBundle({ ...bundle, record: [...lines, { t: 2, type: 'told', who: 9, text: 'Hello.' }] }), /^Error: Line 4 \(told\): no mind 9 has entered\.$/);
  assert.throws(() => checkedBundle({ ...bundle, record: lines.slice(1) }), /Line 0 \(change\): the first line is a start\./);
  await assert.rejects(unpack(await gzip(`${head()}\n${JSON.stringify(lines[0])}\n{"t":1,"type":"fact"}\n`)), /Line 1 \(fact\): a record has no such line\./);
  assert.throws(() => checkedBundle({ ...bundle, record: undefined }), new RegExp(NO_SCENE));
  assert.throws(() => checkedBundle({ ...bundle, about: 'none' }), new RegExp(NO_SCENE));
  assert.throws(() => checkedBundle({ ...bundle, jacklings: undefined }), new RegExp(NO_SCENE));
});

test('a hand-made file is a scene with all a scene has: what it says wrongly of itself and of its stage is left out', () => {
  const made = checkedBundle({ ...bundle, cover: 7, extra: 1, usage: { 1: { input: 3, output: 'many' }, mia: { input: 1 }, 2: 'much' },
    about: { id: 'k7pm2xq9fte', stage: { id: 'Not A Stage', version: 1 }, saving: 'most', title: 'Mine', teaser: 3, state: 'gone', ended: { why: 9, by: 'luck' }, owner: 'x',
             roles: { picker: { title: 'Picker', count: 2, model: 5, told: 'Pick.', without: ['say', 3], each: [{ told: 'You first.', model: 7 }] }, odd: 'no' } },
    stage: { name: 'orchard', minutes: 'ten', settings: { trees: { title: 'Trees', usual: 3, type: 'number' }, odd: 'no' }, roles: { picker: { title: 'Picker', model: 5 } },
             behaviours: { shares: { title: 'Shares', what: 'gives away', counted: true, more: 1 }, odd: null }, notes: { 'jacklings/film': 'Show the trees.', other: 7 } } });
  assert.deepEqual(made.about, { id: 'k7pm2xq9fte', title: 'Mine', state: 'done', ended: null });
  assert.deepEqual(['Watch who shares.', 3].map(watch => checkedBundle({ ...bundle, stage: { card: { watch } } }).stage.card.watch), ['Watch who shares.', undefined], 'what to watch for is kept where it is said');
  assert.deepEqual(made.stage, { card: { title: '', about: '', teaser: '' }, rules: [], ends: '', settings: { trees: { title: 'Trees', usual: 3 } }, roles: { picker: { title: 'Picker' } } });
  assert.deepEqual([made.cover, 'extra' in made, made.usage], [null, false, { 1: { input: 3, cached: 0, output: 0 } }]);
  assert.deepEqual(checkedBundle({ ...bundle, stage: {}, usage: undefined }).stage, EMPTY_STAGE);
  const live = { ...bundle.about, stage: { id: 'mia/hill', version: 3, build: 'b1' }, state: 'recording', ended: null } as const;
  assert.deepEqual(checkedBundle({ ...bundle, about: live }).about, live);
});

test('a hand-made file keeps only looks that are sound, and only layers that are of its record and point at it', () => {
  const layer = (of: string) => ({ lens: 'mia/film', title: 'Film', build: 'b', of, made: { at: 1, paid: 9 }, shows: { marks: [{ steps: [999], text: 'Beyond.' }, { steps: [3], text: 'Here.' }],
                                   film: { shots: [{ shot: 'take', from: 2, to: 3, seconds: 3, on: 77, voice: { step: 3, part: 'never said' } }] } } });
  const made = checkedBundle({ ...bundle, looks: { shapes: { lamp: LAMP, wrong: { parts: 'many' } }, blocks: { grass: { colour: 'green' } }, items: { lamp: { colour: '#f4d35e', shape: 'lamp' } }, acts: { fact: { icon: 'dot', moves: 'fly' } } },
                         layers: [layer(recordHash(lines)), layer(recordHash(lines.slice(0, 3))), layer(''), 'nothing', null] });
  assert.deepEqual(made.looks, { ...NO_LOOKS, shapes: { lamp: LAMP }, items: { lamp: { colour: '#f4d35e', shape: 'lamp' } } });
  assert.deepEqual(made.layers, [{ lens: 'mia/film', title: 'Film', build: 'b', of: recordHash(lines), made: { at: 1 }, shows: { film: { shots: [{ shot: 'take', from: 2, to: 3, seconds: 3 }] }, marks: [{ steps: [3], text: 'Here.' }] } }]);
  assert.deepEqual(checkedBundle({ ...bundle, looks: undefined, layers: undefined }).looks, NO_LOOKS);
});

test('a look may draw a thing as the figure of the jackling a fact names, and lay it down, also in a state, and name the fact by which a jackling sits; anything else there is left out', () => {
  const corpse = { figure: 'of', lying: true }, sleeper = { colour: '#fff', states: [{ when: { is: 'asleep' }, lying: true }] };
  const made = checkedBundle({ ...bundle, looks: { items: { corpse, sleeper, flat: { lying: 'yes' }, nobody: { figure: '' } } } });
  assert.deepEqual(made.looks.items, { corpse, sleeper });
  const jackling = (sits: unknown) => checkedBundle({ ...bundle, looks: { jackling: { sits } } }).looks.jackling;
  assert.deepEqual([jackling('sits'), jackling(0.4)], [{ sits: 'sits' }, NO_LOOKS.jackling]);
});

test('the looks of a scene name what moves its story; highlights that are not lists of names are none', () => {
  const highlights = { acts: ['ring'], effects: ['rings'] };
  assert.deepEqual(checkedBundle({ ...bundle, looks: { acts: { ring: { icon: 'bell' } }, highlights } }).looks, { ...NO_LOOKS, acts: { ring: { icon: 'bell' } }, highlights });
  assert.deepEqual(checkedBundle({ ...bundle, looks: { acts: { ring: { icon: 'bell' } }, highlights: { acts: 'ring' } } }).looks.highlights, NO_LOOKS.highlights);
});

test('a scene has its jacklings by their numbers, and a number it does not have is no jackling of it', () => {
  const avet: Member = { number: 2, name: 'Avet', actor: 0, role: 'thief', model: 'a', look: jacklingLook('Avet') };
  assert.equal(memberOf([avet], 2), avet);
  assert.throws(() => memberOf([avet], 7), /This scene has no jackling 7\./);
});

test('a member of a hand-made file has all a member has; one without a name, a sound look or an actor is left out', () => {
  const avet = { number: 1, name: 'Avet', actor: 0, role: 'thief', model: 'a' };
  const made = checkedBundle({ ...bundle, jacklings: [{ ...avet, look: { hat: 'crown' } }, { ...avet, number: 2, name: 'Belu', look: jacklingLook('Belu') }, { number: 3, name: 'Cobu', actor: 1, model: 7, more: 'x', look: jacklingLook('Cobu') }, { number: 4, name: 'Dalu', look: jacklingLook('Dalu') }, { number: 5, actor: 0, look: jacklingLook('Elu') }, 'nobody'] });
  assert.deepEqual(made.jacklings, [{ ...avet, number: 2, name: 'Belu', look: jacklingLook('Belu') }, { number: 3, name: 'Cobu', actor: 1, role: '', model: '', look: jacklingLook('Cobu') }]);
});

test('a stage pins at most three facts, each under a short label: else its look is left out', () => {
  const pins = (pinned: unknown) => checkedBundle({ ...bundle, looks: { ...NO_LOOKS, stage: { pinned } } } as never).looks.stage;
  const day = { fact: 'day', label: 'Day' };
  assert.deepEqual(pins([day, day, day]), { pinned: [day, day, day] });
  for (const wrong of [[day, day, day, day], [{ fact: 'day' }], [{ ...day, label: ' ' }], [{ ...day, label: 'x'.repeat(25) }], [{ ...day, colour: '#fff' }], 'day']) assert.deepEqual(pins(wrong), {});
});

test('each format since the oldest known has its step to the next, and none skips one', () => {
  assert.equal(OLDEST + STEPS.length, FORMAT);
  STEPS.forEach((step, at) => assert.equal(step({ format: OLDEST + at, record: [] }).format, OLDEST + at + 1));
});

test('a host of format 24 has no place and stays unseen; from format 25 on one with a place is a figure, and a film may be on it', () => {
  const asked = (at?: [number, number, number]): Line[] => [...lines, { t: 2, type: 'enter', thing: { what: 'host', id: 2, name: 'Interviewer', setting: 'interviewer', ...at && { at } } }, { t: 3, type: 'act', who: 2, tool: 'ask', args: { text: 'Why?' } }];
  const old = checkedBundle({ ...bundle, format: 24, record: asked() } as never), film = (record: Line[]) => filmed({ shots: [{ shot: 'take', from: 4, to: 5, seconds: 2, on: 2 }] }, record, NO_LOOKS).film.shots[0];
  assert.deepEqual([old.format, old.record, figuresOf(old.record).map(one => one.id)], [FORMAT, asked(), [1]]);
  assert.deepEqual([film(old.record), film(asked([1, 0, 1]))], [{ shot: 'take', from: 4, to: 5, seconds: 2 }, { shot: 'take', from: 4, to: 5, seconds: 2, on: 2 }]);
});

test('a scene of format 25, where wheat was a block of ground, plays as it did; from format 26 on a growth stands on a block, each in one place', () => {
  const grown = (blocks: ThingState[], things: ThingState[]): Line[] => [{ ...lines[0], blocks: sectioned(blocks), things } as Line, ...lines.slice(1)];
  const field: ThingState = { what: 'block', kind: 'wheat', at: [0, 0, -1], grown: 1 }, { growths: _, ...looks } = NO_LOOKS;
  const old = checkedBundle({ ...bundle, format: 25, looks: { ...looks, blocks: { wheat: { colour: '#d3a640' } } }, record: grown([field], []) } as never);
  assert.deepEqual([old.format, old.looks.growths, old.looks.blocks.wheat, thingsAfter(old.record).get('block 0,0,-1')], [FORMAT, {}, { colour: '#d3a640' }, field]);
  const wheat: ThingState = { what: 'growth', id: 'g1', kind: 'wheat', at: [0, 0, 0] }, soil: ThingState = { what: 'block', kind: 'soil', at: [0, 0, -1] }, stone: ThingState = { what: 'block', kind: 'stone', at: [0, 0, 0] };
  const now = checkedBundle({ ...bundle, looks: { ...NO_LOOKS, growths: { wheat: { colour: '#d3a640' } } }, record: grown([soil, stone], [wheat]) } as never);
  assert.deepEqual([thingsAfter(now.record).get('growth g1'), lookOf(now.looks, wheat)], [wheat, { colour: '#d3a640' }]);
});

test('from format 20 on, a take\'s narration and headline are its words on screen, narration first; a card and a layer with no film stay as they are', () => {
  const card = { shot: 'card', text: 'Later', sub: 'says nothing' }, review = { lens: 'review', shows: { words: { name: 'x' } } };
  const scene = { format: 20, record: [], layers: [review, { lens: 'a/film', shows: { film: { title: 'T', shots: [card,
    { shot: 'take', from: 1, to: 2, seconds: 3, headline: 'Two gone.', says: 'They waited.', on: 1 }, { shot: 'take', from: 2, to: 2, seconds: 1 }] } } }] };
  assert.deepEqual(STEPS[20 - OLDEST]!(scene), { format: 21, record: [], layers: [review, { lens: 'a/film', shows: { film: { title: 'T', shots: [card,
    { shot: 'take', from: 1, to: 2, seconds: 3, on: 1, words: [{ role: 'narration', text: 'They waited.' }, { role: 'headline', text: 'Two gone.' }] }, { shot: 'take', from: 2, to: 2, seconds: 1 }] } } }] });
});

test('from format 21 on, a stage\'s card has its teaser: one it had stays; else the first sentence of its about, cut to a teaser\'s words', () => {
  const card = (about: string, teaser?: string) => ({ format: 21, record: [], stage: { rules: [], card: { title: 'Orchard', about, ...teaser !== undefined && { teaser } } } });
  const teaserOf = (scene: Record<string, unknown>) => (STEPS[21 - OLDEST]!(scene) as { stage: StageShown }).stage.card.teaser;
  assert.equal(teaserOf(card('What do AIs do when they wake up hungry? Find out.')), 'What do AIs do when they wake up hungry?');
  assert.equal(teaserOf(card('A round island with loose grey blocks on it: usually a single one, near the middle.')), 'A round island with loose grey blocks on it: usually…');
  assert.equal(teaserOf(card('Bells.', 'Who rings?')), 'Who rings?');
  assert.equal(teaserOf(card('')), '');
  assert.deepEqual(STEPS[21 - OLDEST]!({ format: 21, record: [] }), { format: 22, record: [], stage: { card: { teaser: '' } } });
});

test('a real scene of format 19 is brought up to date as it is read: its runtime is in its start line, its layers follow its record, and its film\'s narration and headlines are words on screen, its stage has a teaser', async () => {
  const file = readFileSync(join(import.meta.dirname, 'fixtures', 'the-apple-that-came-too-late.jacky'));
  const scene = await unpack(new Blob([file])), start = startOf(scene.record);
  assert.deepEqual([scene.format, start.minutes, start.settings, Object.keys(scene.stage.settings)], [FORMAT, 10, { size: 'medium', trees: 'few' }, ['size', 'trees']]);
  assert.deepEqual(scene.jacklings.map(member => member.name), ['Zabu', 'Maple', 'Yovi']);
  assert.equal(scene.stage.card.teaser, 'An island shaped as land is: plains and hills, a…', 'its stage\'s teaser, from its about');
  assert.deepEqual(scene.layers.map(layer => [layer.lens, Object.keys(layer.shows), layer.of]), [['review', ['words'], recordHash(scene.record)], ['jacklings/film', ['film', 'gists'], recordHash(scene.record)]],
    'the old review lens\'s layer is the review\'s');
  const things: Things = new Map();
  for (const line of scene.record) take(things, line);
  assert.ok(things.size > 100, 'it plays to its end');
  const kinds = [...things.values()].map(thing => thing.kind);
  assert.deepEqual(['tree', 'trunk', 'bush', 'apple'].filter(kind => !kinds.includes(kind)), [], 'what grew on its orchard stands as it was recorded, whatever plants need now');
  const film = scene.layers[1]!.shows.film!, takes = film.shots.filter(shot => shot.shot === 'take');
  assert.ok(takes.every(shot => !('says' in shot) && !('headline' in shot)), 'its narration and headlines are words on screen');
  assert.deepEqual([...new Set(takes.flatMap(shot => shot.words ?? []).map(one => one.role))], ['narration']);
  assert.equal(takes.filter(shot => shot.words?.length).length, 1);
  const again = filmed(film, scene.record, scene.looks);
  assert.deepEqual([again.film, again.leftOut], [film, []], 'its film still plays as it is');
  assert.ok(reel(film, scene.record).length > 60);
  assert.deepEqual(await unpack(await pack(scene)), scene, 'packed again, it is of the format of now');
});
