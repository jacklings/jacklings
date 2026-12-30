// Scenes from start to file, without any AI: recorded through their phases, lensed, kept, exported, brought in again, quit and taken up.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { lengthOf, type Line } from '@jacklings/record';
import { after, before, test } from 'node:test';
import { aisOf, type MindKind } from '@jacklings/engine';
import { REFUSED } from '@jacklings/host';
import { FORMAT, OLDEST, REVIEW, recordHash, unpack, checkedBundle, type About, named, wordsOf } from '@jacklings/scene';
import type { Home } from '../src/home.ts';
import { Recorder } from '../src/recorder.ts';
import type { StartWish } from '../src/start.ts';
import { filmLayer, Scenes } from '../src/scenes.ts';
import { fakeAis, freshHome, releaseInstalled, shippedAnswers, until } from './help.ts';

const home = freshHome(), GARDEN = 'jacklings/garden', COUNTED = 'jacklings/looking', FILM = 'jacklings/film';
let look = 0, hangs = false, fails = '';
const RAW = 'Error: spawn /home/someone/.local/bin/claude ENOENT (key not-a-real-key)\n';
const answers = (question: string) => (fails && question.includes(fails) ? new Error(RAW)
  : hangs && question.startsWith('You are the supervising editor') ? undefined : shippedAnswers(look)(question));
let fake = fakeAis(answers), recorder: Recorder, id = '';

before(async () => {
  await releaseInstalled(home);
  recorder = await Recorder.open({ says: () => {}, home, ais: fake.ais, browser: null });
});
after(() => recorder.close('The test is over.'));

const file = (name: string, of = id) => join(home.scenes, of, name);
const json = (name: string, of = id) => JSON.parse(readFileSync(file(name, of), 'utf8'));
const acts = () => recorder.scenes.record(id).filter(line => line.type === 'act' && line.tool === 'look').length;
/** Who made them: each runs on its own, so in no order that means anything. */
const lensesOf = (layers: readonly { lens: string }[]) => layers.map(layer => layer.lens).sort();
const ALL = [FILM, COUNTED].sort(), MADE = [...ALL, REVIEW].sort();
const runs = (lenses: string[], model = 'fake/big') => lenses.map(lens => ({ lens, model }));

test('a scene is recorded on a stage that ships: its folder is its bundle unpacked, written as it goes', async () => {
  id = await recorder.start({ stage: GARDEN, lenses: runs(ALL), settings: { minutes: 5, size: 'small' }, cast: [1, 2].map(() => ({ role: 'jackling', model: 'fake/big', prompt: '', count: 1 })) });
  await until(() => acts() === 2, 'both jacklings looked around');
  const scene = recorder.scenes.going.get(id)!, list = recorder.scenes.listed(id)!;
  assert.deepEqual([list.state, list.ended, list.stage, list.models, list.working, list.layers], ['recording', null, { id: GARDEN, version: 1, build: recorder.library.about((await recorder.library.get(GARDEN))!).build, name: 'garden', title: 'Garden' }, ['fake/big', 'fake/big'], null, []]);
  assert.equal(named(list, list.layers), 'No name yet');
  assert.equal(readFileSync(file('record.jsonl'), 'utf8').trim().split('\n').length, scene.lines.length);
  const seconds = recorder.scenes.listed(id)!.seconds;
  assert.ok(seconds > 0 && seconds <= recorder.scenes.record(id).at(-1)!.t, 'as far as the record goes');
  assert.deepEqual(json('jacklings.json'), scene.jacklings);
  assert.deepEqual([json('stage.json').card.title, scene.params.cast.length, Object.keys(json('looks.json').blocks)], ['Garden', 2, ['grass']]);
  await assert.rejects(recorder.start({ stage: 'jacklings/nowhere' }), /There is no such stage\./);
});

test('stopped, it goes on to its epilogue and a visit by a host the setting gave, then it is reviewed on the usual AI, and each lens chosen at its start runs on its own, with its own AI', async () => {
  const scene = recorder.scenes.going.get(id)!;
  look = scene.lines.findIndex(line => line.type === 'act' && line.who === 1);
  scene.stop();
  await until(() => recorder.scenes.about(id)!.state !== 'recording', 'the jacklings say goodbye, and the visitor comes and leaves', 20_000);
  assert.deepEqual(await recorder.finished(id), {});
  const bundle = recorder.scenes.bundle(id), makings = recorder.scenes.makings(id);
  const host = bundle.jacklings.find(member => 'setting' in member);
  assert.deepEqual(host && { ...host, look: undefined }, { number: 3, name: 'Visitor', model: 'fake/big', setting: 'visitor', look: undefined }, 'the host is a member, from its setting, on the usual AI');
  assert.ok(bundle.record.some(line => line.type === 'told' && line.who === 3 && line.text === `In the garden: ${bundle.jacklings.filter(member => 'actor' in member).map(member => member.name).join(', ')}.`), 'it is told what its stage tells it');
  assert.ok(bundle.record.some(line => line.type === 'act' && line.who === 3 && line.tool === 'leave'), 'it acts with its own tool');
  assert.deepEqual(lensesOf(bundle.layers), MADE);
  assert.equal(bundle.layers[0]!.lens, REVIEW, 'the review first');
  for (const layer of bundle.layers) assert.equal(layer.of, recordHash(bundle.record), `${layer.lens} was made of the record with its visit`);
  const [counted, review, film] = [COUNTED, REVIEW, FILM].map(lens => bundle.layers.find(layer => layer.lens === lens));
  assert.deepEqual([counted!.made.model, review!.made.model, film!.made.model], ['fake/big', 'fake/big', 'fake/big']);
  assert.deepEqual(review!.shows.words, { name: 'One look', teaser: 'Someone looks around.', summary: 'A jackling looked around.' });
  assert.deepEqual([film!.shows.film!.title, film!.shows.film!.shots.length], ['Alone', 1]);
  assert.ok(fake.asked.some(question => question.startsWith('Cut a film') && !question.includes('A jackling looked around.')), 'the film is cut from the scene alone, not from the review');
  const chapters = review!.shows.chapters!;
  assert.ok(fake.read.length === chapters.length && fake.read.every(said => /^Lines: \d+/.test(said)), 'each chapter is written with the record tools at hand');
  assert.deepEqual([chapters[0]!.from, chapters.at(-1)!.to, chapters[0]!.title, chapters[0]!.who], [0, bundle.record.length - 1, 'Looking around', [1]], 'its chapters span the record, with who has a line in them');
  assert.deepEqual([makings[REVIEW]!.usage!.paid, makings[REVIEW]!.calls.length], ['api', chapters.length + 2], 'what it cost stays in the log: the chapters found, each written, and the words');
  assert.ok(existsSync(file('log/layers/review.json')) && existsSync(file('layers/jacklings/looking.json')));
  assert.ok(!existsSync(file('work.json')) && !recorder.scenes.going.has(id));
  const list = recorder.scenes.listed(id)!;
  assert.deepEqual([list.state, list.working, list.ended, named(list, list.layers, filmLayer(list.layers)), wordsOf(list.layers).summary],
    ['done', null, { why: 'The visitor left.', by: 'stage' }, 'Alone', 'A jackling looked around.'], 'stopped, the play went on to the epilogue and the visit, which ended as the visitor left');
  assert.ok(list.film!.seconds > 0 && recorder.scenes.posterWanted(id) && list.cover === null);
  assert.deepEqual(list.layers.map(layer => [layer.lens, layer.data, Object.keys(layer.shows)]).sort(), [[FILM, undefined, ['film']], [COUNTED, undefined, []], [REVIEW, undefined, ['words']]], 'a list has of each layer what names the scene');
});

test('one picture: the poster or one of its own, the last set wins', () => {
  const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;
  assert.equal(recorder.scenes.setCover(id, 'no picture'), false);
  assert.equal(recorder.scenes.setCover(id, jpeg), true);
  const list = recorder.scenes.listed(id)!;
  assert.ok(list.cover! > 0 && !recorder.scenes.posterWanted(id) && recorder.scenes.bundle(id).cover === jpeg);
  assert.equal(recorder.scenes.setCover(id, null), true);
  assert.equal(recorder.scenes.coverFile(id), null);
});

test('the title and teaser set by hand are in about.json, over what the layers say', () => {
  assert.equal(recorder.scenes.setWords(id, 'Mine', ''), null);
  assert.deepEqual([recorder.scenes.about(id)!.title, recorder.scenes.about(id)!.teaser], ['Mine', '']);
  assert.equal(recorder.scenes.setWords(id, '', null), null);
  const about: About = recorder.scenes.about(id)!;
  assert.ok(!('title' in about) && !('teaser' in about));
  assert.match(recorder.scenes.setWords(id, 'x'.repeat(200), null)!, /at most/);
});

test('a scene as a file holds nothing of this computer, and is brought in again, done', async () => {
  const { name, file: packed } = await recorder.scenes.packed(id), bundle = await unpack(new Blob([new Uint8Array(packed)]));
  assert.equal(name, `alone-${id}.jacky`);
  assert.deepEqual(bundle, JSON.parse(JSON.stringify(recorder.scenes.bundle(id))));
  const told = JSON.stringify(bundle);
  for (const local of [home.folder, '"cost"', '"paid"', 'session 1', '"leftOut"']) assert.ok(!told.includes(local), local);
  assert.ok(bundle.format === FORMAT && bundle.looks.blocks.grass);
  const elsewhere = new Scenes(freshHome());
  assert.deepEqual(await elsewhere.import(new Blob([new Uint8Array(packed)])), { id });
  assert.deepEqual(elsewhere.bundle(id), bundle);
  assert.equal(elsewhere.about(id)!.state, 'done');
  assert.deepEqual(await elsewhere.import(new Blob([new Uint8Array(packed)])), { id }, 'one that is here already stays');
  assert.deepEqual(await elsewhere.import(new Blob(['no scene'])), { error: 'This is no scene.' });
});

test('a scene from a file is brought in as it is', async () => {
  const file = readFileSync(join(import.meta.dirname, '..', '..', 'player', 'examples', 'orchard.jacky'));
  const brought = await recorder.scenes.import(new Blob([new Uint8Array(file)]));
  assert.ok('id' in brought);
  const bundle = recorder.scenes.bundle(brought.id);
  assert.deepEqual(checkedBundle(JSON.parse(JSON.stringify(bundle))), bundle, 'it is a sound scene');
  assert.ok(wordsOf(bundle.layers).summary && Object.keys(bundle.looks.shapes).length > 0 && bundle.record.length > 100);
  recorder.scenes.delete(brought.id);
  assert.equal(recorder.scenes.known(brought.id), false);
});

test('a film from a file is a layer made by hand, of the film lens here, with its title and build: only what fits the record, and nothing if none of it does', async () => {
  const before = recorder.scenes.layers(id).find(layer => layer.lens === FILM)!;
  assert.equal(await recorder.setLayer(id, FILM, { film: { title: 'Mine', shots: [{ shot: 'take', from: 99999, to: 99999, seconds: 3 }] } }), 'That is no film of this scene: none of its takes fit.');
  assert.equal(await recorder.setLayer(id, FILM, { film: { title: 'Mine', shots: [{ shot: 'take', from: 1, to: look, seconds: 3, on: 1 }, { shot: 'take', from: 99999, to: 99999, seconds: 3 }] } }), null);
  const mine = recorder.scenes.layers(id).find(layer => layer.lens === FILM)!;
  const lens = (await recorder.library.lens(FILM))!;
  assert.deepEqual([mine.shows.film!.title, mine.shows.film!.shots.length, mine.made.model, mine.title, mine.build, mine.of], ['Mine', 1, undefined, lens.card.title, lens.build, before.of]);
  assert.equal(await recorder.setLayer(id, COUNTED, { marks: [{ steps: [99999], jackling: 1, text: 'Never.' }] }), 'That is no layer of this scene: nothing in it fits its record.');
  assert.equal(await recorder.setLayer(id, REVIEW, { words: { name: 'Mine' } }), 'There is no lens "review".', 'the review is made, never set by hand');
  assert.equal(await recorder.setLayer(id, 'mia/notes', { words: { name: 'Notes' } }), 'There is no lens "mia/notes".', 'a layer by hand is of a lens this computer has');
  assert.equal(await recorder.setLayer(id, FILM, null), null);
  assert.deepEqual(lensesOf(recorder.scenes.layers(id)), [COUNTED, REVIEW]);
});

test('a lens is run by hand, with a focus, on its own: no other lens runs with it, and none is needed before it', async () => {
  fake.asked.length = 0;
  const film = await recorder.run(id, { lens: FILM, model: 'fake/big', focus: 'Tell it from the first one\'s side.' });
  assert.ok('done' in film);
  assert.deepEqual(await recorder.run(id, { lens: COUNTED, model: 'fake/big' }), { refused: 'The scene is being worked on already.' });
  assert.equal(await film.done, null);
  assert.ok(fake.asked.some(question => question.includes('Tell it from the first one\'s side.')));
  assert.ok(!fake.asked.some(question => question.includes('Below is the spine')), 'reviewed already, it is not reviewed again');
  assert.deepEqual(recorder.scenes.layers(id).find(layer => layer.lens === FILM)!.made.focus, 'Tell it from the first one\'s side.', 'its layer carries its focus');
  assert.deepEqual(await recorder.run(id, { lens: 'jacklings/nothing', model: 'fake/big' }), { refused: 'There is no lens "jacklings/nothing".' });
  const counted = await recorder.run(id, { lens: COUNTED, model: 'none/at-all' });
  assert.ok('done' in counted && await counted.done === null, 'a lens that asks no AI needs none');
  assert.equal(recorder.scenes.about(id)!.state, 'done');
});

test('a lens that builds on the review brings it first, where the scene is not reviewed; one that does not, runs without it; a review that fails stops no lens, and leaves nothing of this computer in the scene\'s file or in why it made nothing: what the AI said stays in the scene\'s log', async () => {
  const errors = () => readFileSync(file('log/errors.txt'), 'utf8'), local = /someone|not-a-real-key|ENOENT/;
  const reviewed = () => recorder.scenes.layers(id).find(layer => layer.lens === REVIEW)?.made.at;
  await recorder.setLayer(id, REVIEW, null);
  const counted = await recorder.run(id, { lens: COUNTED, model: 'fake/big' });
  assert.ok('done' in counted && await counted.done === null);
  assert.deepEqual([reviewed(), recorder.scenes.failed(id), recorder.scenes.listed(id)!.review], [undefined, [], 'none'], 'the lens builds on nothing the review makes');
  fails = 'Below is the spine';
  const film = await recorder.run(id, { lens: FILM, model: 'fake/big' });
  assert.ok('done' in film && await film.done === null, 'the lens runs all the same');
  assert.deepEqual(recorder.scenes.failed(id).map(one => [one.lens, one.title, one.why]), [[REVIEW, 'Review', REFUSED.failed]]);
  assert.equal(reviewed(), undefined);
  const { file: packed } = await recorder.scenes.packed(id);
  for (const shared of [JSON.stringify(recorder.scenes.layers(id)), JSON.stringify(recorder.scenes.failed(id)), JSON.stringify(await unpack(new Blob([new Uint8Array(packed)])))])
    assert.doesNotMatch(shared, local);
  assert.ok(errors().includes(`Review: Refused: ${REFUSED.failed} ${RAW.trim()}`) && errors().includes(`Review: ${REFUSED.failed} ${RAW.trim()}`), errors());
  fails = '';
  const mended = await recorder.run(id, { lens: FILM, model: 'fake/big' });
  assert.ok('done' in mended && await mended.done === null);
  assert.ok(reviewed()! > 0 && recorder.scenes.layers(id)[0]!.lens !== REVIEW, 'reviewed now, after what was made before');
  assert.deepEqual(recorder.scenes.failed(id), [], 'a layer made clears why the review made nothing');
});

test('a review that holds less than the review makes today is made again, in its place, before the next lens that builds on it', async () => {
  const review = () => recorder.scenes.layers(id).find(layer => layer.lens === REVIEW)!;
  recorder.scenes.keepLayer(id, { layer: { ...review(), build: 'old', made: { at: 1 }, shows: { words: { name: 'Old', summary: 'Words only.' } } }, dropped: 0, leftOut: [], calls: [] });
  assert.equal(recorder.scenes.listed(id)!.review, 'none');
  const film = await recorder.run(id, { lens: FILM, model: 'fake/big' });
  assert.ok('done' in film && await film.done === null);
  assert.ok(review().build !== 'old' && review().shows.chapters!.length > 0 && recorder.scenes.listed(id)!.review === 'done', 'the review is made again, before the lens');
  assert.equal(recorder.scenes.layers(id).filter(layer => layer.lens === REVIEW).length, 1);
});

test('quitting ends a scene that runs, and cuts off a lens: the next start ends what is left and takes it up with the answers it had', async () => {
  hangs = true;
  fake.asked.length = 0;
  const film = await recorder.run(id, { lens: FILM, model: 'fake/big', focus: 'Short.' });
  assert.ok('done' in film);
  await until(() => fake.asked.some(question => question.startsWith('You are the supervising editor')), 'the film waits for its screening');
  const left = recorder.scenes.work(id)!, asked = [...fake.asked];
  assert.deepEqual([left.queue, left.kept.length], [[{ lens: FILM, model: 'fake/big', focus: 'Short.' }], asked.length - 1]);
  const other = await recorder.start({ stage: GARDEN, lenses: runs(ALL), settings: { minutes: 5 } });
  await until(() => recorder.scenes.record(other).some(line => line.type === 'act'), 'the other one looks around');
  look = recorder.scenes.record(other).findIndex(line => line.type === 'act');
  recorder.close('The recorder was stopped.');
  assert.equal(await film.done, 'The recorder was stopped.');
  assert.deepEqual(recorder.scenes.work(id), left);
  assert.deepEqual([recorder.scenes.about(id)!.state, recorder.scenes.about(other)!.state], ['lenses', 'recording']);
  assert.deepEqual(recorder.scenes.about(other)!.ended, { why: 'The recorder was stopped.', by: 'quit' });

  hangs = false;
  fake = fakeAis(answers);
  recorder = await Recorder.open({ says: () => {}, home, ais: fake.ais, browser: null });
  const old = recorder.scenes.layers(id).find(layer => layer.lens === FILM)!.made.at;
  await recorder.takeUp();
  assert.ok(fake.asked.length > 0 && fake.asked.every(question => !asked.slice(0, -1).includes(question)), 'only what had no answer yet is asked');
  const again = recorder.scenes.layers(id).find(layer => layer.lens === FILM)!;
  assert.ok(again.made.at > old && recorder.scenes.makings(id)[FILM]!.calls.filter(call => call.kept).length === left.kept.length);
  assert.ok(!existsSync(file('work.json')) && !recorder.scenes.working.has(id));
  assert.deepEqual([readdirSync(file('layers')).sort(), readdirSync(file('layers/jacklings')).sort()], [['jacklings', 'review.json'], ['film.json', 'looking.json']]);
  assert.deepEqual([recorder.scenes.about(id)!.state, recorder.scenes.about(other)!.state], ['done', 'done']);
  assert.deepEqual(lensesOf(recorder.scenes.layers(other)), MADE);
});

test('after a scene each lens chosen at its start runs on its own: one that fails stops no other, each asks its own model, one not chosen does not run', async () => {
  await assert.rejects(recorder.start({ stage: GARDEN, lenses: runs(['mia/nowhere']) }), /There is no lens "mia\/nowhere" that builds here\./);
  const one = await recorder.start({ stage: GARDEN, lenses: [{ lens: FILM, model: 'none/at-all' }, { lens: COUNTED, model: 'fake/small' }], settings: { minutes: 5 } });
  await until(() => recorder.scenes.record(one).some(line => line.type === 'act'), 'it looks around');
  look = recorder.scenes.record(one).findIndex(line => line.type === 'act');
  recorder.scenes.going.get(one)!.stop();
  await until(() => recorder.scenes.about(one)!.state === 'done', 'the scene ends, and its lenses are done', 20_000);
  assert.deepEqual(recorder.scenes.failed(one).map(failed => [failed.lens, failed.why]), [[FILM, REFUSED.none]]);
  assert.deepEqual(recorder.scenes.layers(one).map(layer => [layer.lens, layer.made.model]), [[REVIEW, 'fake/big'], [COUNTED, 'fake/small']]);
});

test('a scene ended by hand has no lens follow it, also after the recorder starts again, and one started on it later runs', async () => {
  const one = await recorder.start({ stage: GARDEN, lenses: runs([COUNTED]), settings: { minutes: 5 } });
  await until(() => recorder.scenes.record(one).some(line => line.type === 'act'), 'it looks around');
  recorder.scenes.going.get(one)!.end();
  await recorder.finished(one);
  await recorder.takeUp();
  assert.deepEqual([recorder.scenes.about(one)!.state, recorder.scenes.work(one), recorder.scenes.layers(one), recorder.scenes.failed(one)], ['done', null, [], []]);
  const run = await recorder.run(one, { lens: COUNTED, model: 'fake/small' });
  assert.equal('done' in run && await run.done, null);
  assert.deepEqual(lensesOf(recorder.scenes.layers(one)), [COUNTED]);
});

test('a scene whose AI cannot play is stopped and says why; no lens follows it', async () => {
  const limited: MindKind = { ...fake.ais.kinds.fake!, title: 'Limited', wake(waking) {
    setImmediate(() => { waking.broke?.('No credit left.'); waking.stopped(); });
    return { tell: () => {}, end: () => {} };
  } };
  const own = freshHome();
  await releaseInstalled(own);
  const other = await Recorder.open({ says: () => {}, home: own, ais: aisOf({ ...fake.ais.kinds, limited }, { programs: { install: () => assert.fail('installed') } }), browser: null });
  try {
    const one = await other.start({ stage: GARDEN, lenses: runs([COUNTED]), settings: { minutes: 5 }, cast: [{ role: 'jackling', model: 'limited/x', prompt: '', count: 1 }] });
    await until(() => other.scenes.about(one)!.state === 'done', 'it is stopped');
    const { ended } = other.scenes.about(one)!;
    assert.equal(ended!.by, 'unplayable');
    assert.match(ended!.why, /^\S+ \(Limited\) could not play\. Its error: “No credit left\.”$/);
    assert.deepEqual([other.scenes.work(one), other.scenes.layers(one), other.scenes.failed(one)], [null, [], []]);
  } finally {
    other.close('The test is over.');
  }
});

test('used directly, nothing follows a scene unless asked: a start that names nothing gets the recorder\'s `after`, none unless it was opened with some; `after` names makers, on the usual AI, and a lens of them not here is said, and stops nothing', async () => {
  const ended = async (on: Recorder, wish: Omit<StartWish, 'stage'>) => {
    const one = await on.start({ stage: GARDEN, settings: { minutes: 5 }, ...wish });
    await until(() => on.scenes.record(one).some(line => line.type === 'act'), 'it looks around');
    on.scenes.going.get(one)!.stop();
    await until(() => on.scenes.about(one)!.state === 'done', 'all that follows it is done', 20_000);
    return { layers: lensesOf(on.scenes.layers(one)), failed: on.scenes.failed(one).map(one => [one.lens, one.why]), review: on.scenes.listed(one)!.review };
  };
  assert.deepEqual(await ended(recorder, {}), { layers: [], failed: [], review: 'none' });
  assert.deepEqual(await ended(recorder, { after: ['mia/nowhere', FILM] }), { layers: [FILM, REVIEW].sort(), failed: [['mia/nowhere', 'There is no lens "mia/nowhere".']], review: 'done' }, 'the film brings the review');
  assert.deepEqual(await ended(recorder, { after: [REVIEW] }), { layers: [REVIEW], failed: [], review: 'done' });
  const following = await Recorder.open({ says: () => {}, home, ais: fake.ais, browser: null, after: [COUNTED] });
  try {
    assert.deepEqual(await ended(following, {}), { layers: [COUNTED], failed: [], review: 'none' });
    assert.deepEqual(await ended(following, { lenses: [] }), { layers: [], failed: [], review: 'none' }, 'what its start names wins');
  } finally {
    following.close('The test is over.');
  }
});

test('a scene folder keeps its format: one kept in an older one is brought up to date when the scenes are opened; one that cannot be, or of a format to come, is refused, and says why', () => {
  assert.equal(json('format.json'), FORMAT);
  const old = 'y9esmeuvb87', broken = 'a2b3c4d5e6f', coming = 'b3c4d5e6f7g', folder = (id: string, ...path: string[]) => join(home.scenes, id, ...path);
  const [head, ...record] = gunzipSync(readFileSync(join(import.meta.dirname, '..', '..', 'scene', 'test', 'fixtures', 'the-apple-that-came-too-late.jacky'))).toString('utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
  mkdirSync(folder(old, 'layers', 'jacklings'), { recursive: true });
  for (const part of ['about', 'jacklings', 'stage', 'looks', 'usage']) writeFileSync(folder(old, `${part}.json`), JSON.stringify(head[part]));
  for (const layer of head.layers) writeFileSync(folder(old, 'layers', `${layer.lens}.json`), JSON.stringify(layer));
  writeFileSync(folder(old, 'record.jsonl'), record.map(line => JSON.stringify(line)).join('\n'));
  writeFileSync(folder(old, 'format.json'), '19');
  for (const [id, format] of [[broken, 19], [coming, FORMAT + 1]] as const) {
    mkdirSync(folder(id), { recursive: true });
    writeFileSync(folder(id, 'about.json'), JSON.stringify({ id, state: 'done' }));
    writeFileSync(folder(id, 'format.json'), String(format));
  }
  const scenes = new Scenes(home), start = scenes.record(old)[0] as Extract<Line, { type: 'start' }>;
  assert.deepEqual([scenes.known(old), json('format.json', old), start.minutes, scenes.layers(old).map(layer => [layer.lens, layer.of])],
    [true, FORMAT, 10, [[REVIEW, recordHash(scenes.record(old))], ['jacklings/film', recordHash(scenes.record(old))]]]);
  const whys = [`Scene ${broken} was kept in format 19: A record is a list of lines, and its first line is a start.`, `Scene ${coming} was kept in format ${FORMAT + 1}: this recorder reads formats ${OLDEST} to ${FORMAT}.`];
  assert.deepEqual([scenes.known(broken), scenes.known(coming), scenes.refused(broken), scenes.refused(coming), scenes.all().filter(one => 'error' in one).sort((one, other) => (one.id < other.id ? -1 : 1))],
    [false, false, ...whys, [{ id: broken, state: 'damaged', error: whys[0] }, { id: coming, state: 'unknown', error: whys[1] }]]);
  assert.equal(scenes.refused(id), null);
  for (const one of [old, broken, coming]) rmSync(folder(one), { recursive: true });
});

/** A home of its own with copies of the scene, by the ids given. */
function homeWith(...ids: string[]): Home {
  const other = freshHome();
  for (const one of ids) {
    cpSync(join(home.scenes, id), join(other.scenes, one), { recursive: true });
    writeFileSync(join(other.scenes, one, 'about.json'), JSON.stringify({ ...json('about.json'), id: one }));
  }
  return other;
}

test('a record cut off in the middle of a line, as by a crash, is a scene up to its last whole line: listed, taken up and packed', async () => {
  const cut = 'c4d5e6f7g8h', other = homeWith(cut), path = join(other.scenes, cut, 'record.jsonl'), whole = readFileSync(path, 'utf8'), lines = recorder.scenes.record(id);
  writeFileSync(path, whole.slice(0, -12));
  writeFileSync(join(other.scenes, cut, 'about.json'), JSON.stringify({ ...json('about.json'), id: cut, ended: null, state: 'recording' }));
  const again = await Recorder.open({ says: () => {}, home: other, ais: fake.ais, browser: null });
  try {
    await again.takeUp();
    const { state, ended, seconds } = again.scenes.listed(cut)!;
    assert.deepEqual([state, ended, seconds], ['done', { why: 'The recorder was stopped.', by: 'quit' }, lengthOf([lines.at(-2)!])]);
    assert.deepEqual((await unpack(new Blob([new Uint8Array((await again.scenes.packed(cut)).file)]))).record, lines.slice(0, -1));
  } finally {
    again.close('The test is over.');
  }
});

test('a damaged scene is listed as damaged, saying why, and is deleted; the others are as they were', async () => {
  const whole = 'c4d5e6f7g8h', broken = { a2b3c4d5e6f: 'about.json', b3c4d5e6f7g: 'jacklings.json', d5e6f7g8h9j: 'record.jsonl', e6f7g8h9jkm: 'layers/review.json', f7g8h9jkmnp: 'format.json' };
  const missing = 'g8h9jkmnpqr', inside = 'h9jkmnpqrst', other = homeWith(whole, ...Object.keys(broken), missing, inside), at = (one: string, name: string) => join(other.scenes, one, name);
  mkdirSync(at('e6f7g8h9jkm', 'layers'), { recursive: true });
  for (const [one, name] of Object.entries(broken)) writeFileSync(at(one, name), '{"id": "ha\n');
  rmSync(at(missing, 'about.json'));
  writeFileSync(at(whole, 'work.json'), '{"queue": [');
  const lines = readFileSync(at(inside, 'record.jsonl'), 'utf8').split('\n');
  writeFileSync(at(inside, 'record.jsonl'), lines.with(2, '{"t": 1, "ty').join('\n'));

  const again = await Recorder.open({ says: () => {}, home: other, ais: fake.ais, browser: null }), why = (one: string) => again.scenes.refused(one);
  try {
    await again.takeUp();
    for (const [one, name] of Object.entries(broken)) assert.deepEqual(again.scenes.all().find(({ id }) => id === one), { id: one, state: 'damaged', error: `Scene ${one} is damaged: its ${name} cannot be read.` });
    assert.equal(why(missing), `Scene ${missing} is damaged: its about.json is missing.`);
    assert.deepEqual([again.scenes.ids().sort(), again.scenes.all().length], [[whole, inside], 8]);
    assert.deepEqual({ ...again.scenes.listed(whole), cover: 0 }, { ...recorder.scenes.listed(id), id: whole, cover: 0 });
    assert.throws(() => again.scenes.bundle(inside), { message: `Scene ${inside} is damaged: its record.jsonl cannot be read.` }, 'what the list does not read is found when the scene is opened');
    assert.deepEqual([again.scenes.listed(inside), again.scenes.known(inside)], [null, false], 'and it is listed so from then on');
    again.scenes.delete(missing);
    assert.ok(!existsSync(join(other.scenes, missing)) && why(missing) === null);
    assert.equal(again.forget(false), null);
    assert.deepEqual(readdirSync(other.scenes), []);
  } finally {
    again.close('The test is over.');
  }
});

test('what a recorder that is gone left half made is cleared at the start: scene folders and browser profiles, not what is still made', async () => {
  const whole = 'c4d5e6f7g8h', other = homeWith(whole), ended = spawnSync(process.execPath, ['-e', '']).pid, running = process.ppid;
  const half = (pid: number) => join(other.scenes, `a2b3c4d5e6f.jacklings-${pid}-0a1b2c3d-1`), profile = (pid: number) => join(tmpdir(), `jacklings-poster.jacklings-${pid}-0a1b2c3d-1`), older = join(tmpdir(), 'jacklings-poster-x1Y2z3');
  for (const folder of [half(ended), half(running), profile(ended), profile(running), older]) mkdirSync(folder);
  writeFileSync(join(half(ended), 'record.jsonl'), '{"t": 0, "ty');
  (await Recorder.open({ says: () => {}, home: other, ais: fake.ais, browser: null })).close('The test is over.');
  assert.deepEqual([half(ended), half(running), profile(ended), profile(running), older].map(folder => existsSync(folder)), [false, true, false, true, false]);
  assert.deepEqual(new Scenes(other).all().map(one => one.id), [whole]);
  rmSync(profile(running), { recursive: true });
});
