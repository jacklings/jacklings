// The local API (API.md), against a home of its own with one scene that was played without any AI.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, test } from 'node:test';
import { heldTime, Scene, stageShown, type NodeSetup, type NodeState } from '@jacklings/engine';
import { pack, REVIEW, unpack, wordsOf } from '@jacklings/scene';

import { fromFile, jackpackOf } from '@jacklings/host';
import { serve, type Serving } from '../src/api.ts';
import { lent } from '../src/client.ts';
import { OWN_NAME, packedJackPack } from '@jacklings/pack';
import { Recorder } from '../src/recorder.ts';
import { asker, fakeAis, folderOf, freshHome, MEADOW, releaseInstalled, shippedAnswers, until } from './help.ts';

const COUNT = `import { lens } from '@jacklings/lens';
export default lens({ title: 'Count', about: 'Counts the lines.', makes: ['table'], make: ({ scene }) => ({ table: { title: 'Lines', columns: ['lines'], rows: [[String(scene.record.length)]] } }) });
`;
const home = freshHome(), ID = 'k7pm2xq9fte', GARDEN = 'jacklings/garden', FILM = 'jacklings/film';
let recorder: Recorder, serving: Serving, token = '', said = 0;
const NODE: NodeState = { there: false, enough: false, least: '24', installs: true, site: 'https://nodejs.org' }, installing: string[] = [];
const node: NodeSetup = { state: async () => NODE, install: async () => { if (installing.push('installer') > 1) throw new Error('No installer.'); } };
const { ask, json, post } = asker(() => ({ port: serving.port, token }));
const scene = (more: string) => `/api/scenes/${ID}${more}`;

before(async () => {
  await releaseInstalled(home);
  recorder = await Recorder.open({ says: () => {}, home, ais: fakeAis(question => shippedAnswers(said)(question)).ais, node, browser: null });
  const held = await recorder.library.loaded(GARDEN), time = heldTime();
  const played = new Scene(held.stage!, { id: ID, edition: held.edition, time, seed: 4, params: { settings: { minutes: 0 }, cast: [{ role: 'jackling', model: 'fake/big', prompt: '', count: 1 }], saving: 'medium', minutes: 60 } });
  recorder.scenes.keep(played, stageShown(held.stage!), held.stage!.looks(played.chosen));
  played.start();
  await played.act(1, 'say', { text: 'Hello?' });
  time.pass(3);
  played.end('Ended by hand.');
  said = played.lines.findIndex(line => line.type === 'act');
  recorder.scenes.going.delete(ID);
  held.close();
  // As if the recorder had stopped while it cut the scene's film.
  recorder.scenes.setAbout(ID, { state: 'lenses' });
  recorder.scenes.setWork(ID, { queue: [{ lens: REVIEW, model: '' }, { lens: FILM, model: 'fake/big', focus: 'Short.' }], kept: [] });
  serving = await serve(recorder, 0);
  token = readFileSync(home.token, 'utf8').trim();
});
after(() => serving.stop('The test is over.'));

test('work cut off when the recorder stopped is taken up when it starts: here, the review the scene has not yet, then its film', async () => {
  await until(() => recorder.scenes.about(ID)!.state === 'done', 'the work is done with');
  assert.equal(existsSync(join(home.scenes, ID, 'work.json')), false);
  assert.deepEqual(recorder.scenes.layers(ID).map(layer => layer.lens), [REVIEW, FILM]);
  for (const made of [FILM, REVIEW]) assert.equal(await recorder.setLayer(ID, made, null), null, 'taken away, the scene is as the tests after this one want it: without layers');
});

test('the token is made at the first start, readable only by the person', () => {
  assert.match(token, /^[\w-]{40,}$/);
  assert.equal(statSync(home.token).mode & 0o777, 0o600);
});

test('without the token, or with another, nothing is answered', async () => {
  for (const auth of ['', 'Bearer wrong', token]) {
    const { status, body } = await json('/api/scenes', { auth: auth || ' ' });
    assert.equal(status, 401);
    assert.match(body.error, /token/);
  }
});

test('under another name than its own, nothing is answered: not even with the token', async () => {
  for (const host of ['evil.example:80', `evil.example:${serving.port}`, '127.0.0.1:1', `127.0.0.2:${serving.port}`]) {
    assert.equal((await ask('/api/hello', { host })).status, 403);
    assert.equal((await ask('/', { host })).status, 403);
  }
  assert.equal((await json('/api/hello', { host: `localhost:${serving.port}` })).status, 200);
});

test('no other website may read what it answers', async () => {
  assert.equal((await ask('/api/hello')).headers['access-control-allow-origin'], undefined);
  assert.equal((await ask('/api/hello', { method: 'OPTIONS' })).headers['access-control-allow-origin'], undefined);
});

test('hello: the recorder is there, and which run of it, to anyone who asks under its own name', async () => {
  const { status, body } = await json('/api/hello', { auth: '' });
  assert.equal(status, 200);
  assert.deepEqual(body, { recorder: true, version: JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')).version, run: serving.run });
  assert.match(serving.run, /^[\w-]{20,}$/);
});

test('the AIs there are, and how far each is set up', async () => {
  const { minds, usual } = (await json('/api/minds')).body;
  assert.deepEqual(minds.map((mind: { kind: string; ready: boolean; providers: { models: unknown[] }[] }) => [mind.kind, mind.ready, mind.providers[0]!.models.length]), [['fake', true, 1]]);
  assert.match(usual, /^fake\//);
  const [setup] = (await json('/api/setup')).body;
  assert.deepEqual([setup.kind, setup.there, setup.installs, setup.needsNode, setup.logs, setup.keys], ['fake', true, false, false, false, null]);
  assert.deepEqual((await json('/api/setup/fake/providers')).body, []);
  assert.deepEqual([(await post('/api/setup/fake/install')).body, (await post('/api/setup/nobody/login')).body], [{ error: 'That cannot be done.' }, { error: 'There is no such AI.' }]);
});

test('Node.js: whether it is there and enough, and its installer opened, or why not', async () => {
  assert.deepEqual((await json('/api/node')).body, NODE);
  assert.deepEqual((await post('/api/node/install')).body, { ok: true });
  const refused = await post('/api/node/install');
  assert.deepEqual([refused.status, refused.body], [400, { error: 'No installer.' }]);
});

test('an error of the recorder itself answers 500, with where it was thrown', async t => {
  t.mock.method(recorder.library, 'all', () => { throw new TypeError('all is broken'); });
  const { status, body } = await json('/api/stages');
  assert.deepEqual([status, body.error, body.thrown.name, body.thrown.message], [500, 'all is broken', 'TypeError', 'all is broken']);
  assert.match(body.thrown.stack, /api\.ts:\d+:\d+/);
});

test('a new project: its name checked, made without Node.js; refused, said why', async () => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'projects-'))), folder = join(parent, 'mine');
  const problem = async (query: string) => (await json(`/api/projects/problem?${query}`)).body.problem;
  assert.equal(await problem('name=mine'), null);
  assert.equal(await problem('name=My%20Stages'), 'Which name? In small letters, digits and hyphens.');
  assert.equal((await json('/api/projects/problem?name=mine&parent=projects')).status, 400);
  const refusal = async (wish: object) => (await post('/api/projects', wish)).body.error;
  assert.equal(await refusal({ name: 'mine', parent: 'projects' }), 'In which folder? Its whole path, of a folder that is there: { name, parent }');
  assert.equal(await refusal({ name: 'mine', parent: join(parent, 'none') }), 'In which folder? Its whole path, of a folder that is there: { name, parent }');
  assert.equal(await refusal({ name: 'My Stages', parent }), 'Which name? In small letters, digits and hyphens.');
  assert.equal(await problem(`name=mine&parent=${encodeURIComponent(parent)}`), null);
  assert.deepEqual(await post('/api/projects', { name: 'mine', parent }), { status: 200, body: { folder } });
  assert.ok(existsSync(join(folder, 'package.json')) && !existsSync(join(folder, 'stages')), 'it starts empty');
  assert.equal(await refusal({ name: 'mine', parent }), `There is ${folder} already.`);
  assert.equal(await problem(`name=mine&parent=${encodeURIComponent(parent)}`), `There is ${folder} already.`);
});

test('a project installed as npm says it, again after it failed; refused, said why; closing the request stops npm', { skip: process.platform === 'win32' && 'a shell script' }, async t => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'project-'))), bin = mkdtempSync(join(tmpdir(), 'npm-')), path = process.env.PATH;
  t.after(() => { process.env.PATH = path; NODE.there = NODE.enough = false; });
  process.env.PATH = [bin, path].join(delimiter);
  const npmDoes = (script: string) => writeFileSync(join(bin, 'npm'), `#!/bin/sh\n[ "$1" = config ] && echo http://localhost:9/ && exit\n${script}\n`, { mode: 0o755 });
  const installedWith = async (change: object) => (await ask('/api/projects/install', { method: 'POST', body: JSON.stringify({ folder, ...change }) })).data.toString().trim().split('\n').map(line => JSON.parse(line));
  const installed = () => installedWith({});
  const refusal = async (wish: object) => (await post('/api/projects/install', wish)).body.error;
  const which = 'Which project? Its whole path, of a folder with a package.json: { folder }';
  assert.equal(await refusal({ folder: 'project' }), which);
  assert.equal(await refusal({ folder }), which);
  writeFileSync(join(folder, 'package.json'), '{}');
  assert.equal(await refusal({ folder }), 'Installing a project needs Node.js.');
  NODE.there = true;
  assert.equal(await refusal({ folder }), 'Installing a project needs Node.js.');
  NODE.enough = true;

  npmDoes('echo "no network" >&2\nexit 1');
  assert.deepEqual(await installed(), [{ say: 'no network' }, { error: 'no network' }]);
  assert.ok(existsSync(join(folder, 'package.json')), 'nothing is deleted');
  npmDoes('echo "$@" > asked\necho "added 3 packages"\nprintf "in 2s"');
  assert.deepEqual(await installed(), [{ say: 'added 3 packages' }, { say: 'in 2s' }, { done: { folder } }]);
  assert.equal(readFileSync(join(folder, 'asked'), 'utf8').trim(), 'update --no-package-lock --ignore-scripts --no-audit --no-fund');

  assert.match(await refusal({ folder, add: '@mia/fences', remove: '@mia/fences' }), /^Which JackPack\?/);
  assert.deepEqual(await installedWith({ add: { file: Buffer.from('nothing').toString('base64') } }), [{ error: 'This is no JackPack.' }]);
  assert.deepEqual(await installedWith({ remove: '@mia/fences' }), [{ error: 'This project does not use @mia/fences.' }]);
  assert.deepEqual((await json(`/api/projects/users?folder=${encodeURIComponent(folder)}&jackpack=@mia/fences`)).body, []);

  npmDoes('echo $$ > pid\necho started\nsleep 30\necho finished > finished');
  const closing = new AbortController(), answer = await fetch(`http://127.0.0.1:${serving.port}/api/projects/install`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ folder }), signal: closing.signal });
  const reader = answer.body!.getReader();
  for (let heard = ''; !heard.includes('started');) heard += new TextDecoder().decode((await reader.read()).value);
  assert.equal((await json('/api/settings')).body.busy.installs, 1, 'an install runs');
  closing.abort();
  const pid = Number(readFileSync(join(folder, 'pid'), 'utf8'));
  await until(async () => { try { process.kill(pid, 0); return false; } catch { return true; } }, 'npm is stopped');
  assert.ok(existsSync(join(folder, 'package.json')), 'the project is left as far as it got');
  assert.equal(existsSync(join(folder, 'finished')), false);
  await until(async () => (await json('/api/settings')).body.busy.installs === 0, 'no install runs');

  npmDoes('[ -e running ] && echo two at once\ntouch running\nsleep 0.4\nrm running\necho installed');
  const both = await Promise.all([installed(), installed()]);
  assert.deepEqual(both, [0, 1].map(() => [{ say: 'installed' }, { done: { folder } }]), 'one install of a project at a time: the second waits for the first');
});

test('the stages, each with where it comes from, its settings, roles, verbs, cover and how it starts', async () => {
  const { body } = await json('/api/stages');
  assert.deepEqual(body.map((stage: { id: string }) => stage.id), (await recorder.library.all()).filter(one => one.kind === 'stage').map(one => one.id));
  const garden = body.find((stage: { id: string }) => stage.id === GARDEN);
  assert.deepEqual([garden.name, garden.origin, garden.card.cover, garden.settings.hunger.type, garden.phases.map((phase: { kind: string }) => phase.kind)], ['garden', 'installed', true, 'switch', ['play', 'epilogue', 'visit']]);
  assert.deepEqual(garden.phases[0].phases.map((phase: { kind: string; verbs: string[] }) => [phase.kind, phase.verbs]), [['rest', ['wait']]], 'a phase\'s own line');
  assert.ok(garden.roles.jackling);
  assert.ok(garden.verbs.some((verb: { name: string }) => verb.name === 'wait'));
  const picture = await ask(`/api/stages/${GARDEN}/cover`);
  assert.equal(picture.type, 'image/jpeg');
  assert.deepEqual([...picture.data.subarray(0, 2)], [0xff, 0xd8]);
  const preview = (await json(`/api/stages/${GARDEN}/preview`)).body;
  assert.ok(preview.things.blocks.length > 0 && preview.looks.blocks.grass);
  const two = { settings: {}, cast: [{ role: 'jackling', model: 'fake/big', prompt: 'One.' }, { role: 'jackling', model: 'fake/big', prompt: 'Two.' }] };
  const given = await json(`/api/stages/${GARDEN}?params=${encodeURIComponent(JSON.stringify(two))}`);
  assert.deepEqual(given.body.briefings.map((briefing: { knows: string }) => briefing.knows), ['One.', 'Two.']);
  for (const path of ['/api/stages/jacklings/nowhere', '/api/stages/garden', '/api/stages/jacklings/film', `/api/stages/${GARDEN}/cover/more`]) assert.equal((await json(path)).status, 404, path);
});

test('the scenes on this computer', async () => {
  const { body } = await json('/api/scenes');
  assert.equal(body.length, 1);
  const [listed] = body;
  assert.deepEqual([listed.id, listed.stage.name, listed.stage.id, listed.state, listed.working, listed.ended, listed.layers], [ID, 'garden', GARDEN, 'done', null, { why: 'Ended by hand.', by: 'hand' }, []]);
  assert.deepEqual(listed.models, ['fake/big'], 'of its jacklings, the list has the models');
  const one = await json(scene(''));
  assert.equal(one.body.record[0].type, 'start');
  assert.ok(one.body.stage.card.title === 'Garden' && one.body.looks.blocks.grass);
  const rest = await json(scene('?from=2'));
  assert.equal(rest.body.record.length, one.body.record.length - 2);
  assert.deepEqual([rest.body.stage, rest.body.looks], [undefined, undefined]);
});

test('a damaged scene is in the list, last, saying why; opening it says so, and it is deleted', async () => {
  const other = freshHome(), id = 'a2b3c4d5e6f', error = `Scene ${id} is damaged: its format.json is missing.`;
  mkdirSync(join(other.scenes, id), { recursive: true });
  cpSync(join(home.scenes, ID), join(other.scenes, ID), { recursive: true });
  const second = await serve(await Recorder.open({ says: () => {}, home: other, ais: fakeAis(() => undefined).ais, node, browser: null }), 0);
  try {
    const there = asker(() => ({ port: second.port, token: readFileSync(other.token, 'utf8').trim() }));
    const { body } = await there.json('/api/scenes');
    assert.deepEqual([body.length, body[0].id, body[1]], [2, ID, { id, state: 'damaged', error }]);
    for (const path of ['', '/file', '/layers']) assert.deepEqual(await there.json(`/api/scenes/${id}${path}`).then(({ status, body }) => [status, body]), [400, { error }]);
    assert.deepEqual((await there.post(`/api/scenes/${id}/words`, { title: 'Mine', teaser: null })).body, { error });
    assert.deepEqual((await there.post(`/api/scenes/${id}/delete`)).body, { ok: true });
    assert.deepEqual((await there.json('/api/scenes')).body.map((scene: { id: string }) => scene.id), [ID]);
  } finally {
    second.stop('The test is over.');
  }
});

test('one scene comes with its jacklings, every time it is asked for', async () => {
  const kept = JSON.parse(readFileSync(join(home.scenes, ID, 'jacklings.json'), 'utf8'));
  assert.equal(kept.length, 1);
  assert.deepEqual([kept[0].number, kept[0].role, kept[0].model], [1, 'jackling', 'fake/big']);
  for (const from of [0, 2]) assert.deepEqual((await json(scene(`?from=${from}`))).body.jacklings, kept);
});

test('a scene as a .jacky file: it unpacks, as the player plays it, and nothing of this computer is in it', async () => {
  const answer = await ask(scene('/file'));
  assert.equal(answer.status, 200);
  assert.match(String(answer.headers['content-disposition']), new RegExp(`garden-${ID}\\.jacky`));
  const bundle = await unpack(new Blob([new Uint8Array(answer.data)]));
  assert.equal(bundle.about.id, ID);
  assert.deepEqual(bundle.jacklings, (await json(scene(''))).body.jacklings, 'its jacklings are in it');
  assert.ok(!('models' in bundle.about), 'who its jacklings are is in its jacklings only');
  assert.equal(bundle.stage.card.title, 'Garden');
  assert.ok(bundle.record.some(line => line.type === 'act' && line.tool === 'say'));
  assert.ok(!answer.data.toString('latin1').includes(home.folder));
  assert.ok(!JSON.stringify(bundle).includes(home.folder));
});

test('what is not there is said so, for people', async () => {
  for (const path of ['/api/scenes/zzzzzzzzzzz', '/api/nothing', scene('/cover'), scene('/review'), scene('/layers/more')]) {
    const { status, body } = await json(path);
    assert.equal(status, 404, path);
    assert.equal(typeof body.error, 'string');
  }
  assert.equal((await json('/api/scenes', { method: 'POST', body: '{ no json' })).status, 400);
  const nowhere = await post('/api/scenes', { stage: 'jacklings/nowhere' });
  assert.equal(nowhere.status, 400);
  assert.match(nowhere.body.error, /stage/);
  assert.deepEqual(await post('/api/scenes', { stage: GARDEN, seconds: 1 }), { status: 400, body: { error: 'A start is { "stage", "settings", "cast", "saving", "minutes", "lenses", "after" }: there is no "seconds".' } });
  assert.deepEqual(await post('/api/scenes', { stage: GARDEN, saving: 'lots' }), { status: 400, body: { error: 'The saving is one of none, low, medium, high.' } });
  assert.equal((await ask('/api/hello', { method: 'PUT' })).status, 405);
});

test('outside the API there is nothing: no page, and no player', async () => {
  for (const path of ['/', '/player.js', '/three/three.module.js'])
    assert.equal((await ask(path, { auth: ' ' })).status, 404, path);
});

test('what its owner calls a scene: kept over its layers\' words, and carried in its file', async () => {
  const words = (title: unknown, teaser: unknown) => post(scene('/words'), { title, teaser });
  assert.equal((await words('x'.repeat(81), null)).status, 400);
  assert.equal((await words(' Hello island ', 'Someone calls out, and waits.')).status, 200);
  const [listed] = (await json('/api/scenes')).body;
  assert.deepEqual([listed.title, listed.teaser], ['Hello island', 'Someone calls out, and waits.']);
  const answer = await ask(scene('/file'));
  assert.match(String(answer.headers['content-disposition']), new RegExp(`hello-island-${ID}\\.jacky`));
  const { about } = await unpack(new Blob([new Uint8Array(answer.data)]));
  assert.deepEqual([about.title, about.teaser], [listed.title, listed.teaser]);
  assert.equal((await words('', null)).status, 200, 'back to its layers\' words');
  assert.equal((await json('/api/scenes')).body[0].title, undefined);
});

test('one cover, its owner\'s or the poster of its film: a JPEG, and nothing else', async () => {
  const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;
  assert.deepEqual((await post(scene('/cover'), { jpeg: 'data:image/png;base64,AAAA' })).body, { error: 'That is no picture.' });
  assert.equal((await post(scene('/cover'), { jpeg })).status, 200);
  assert.ok((await json('/api/scenes')).body[0].cover > 0);
  assert.equal((await ask(scene('/cover'))).type, 'image/jpeg');
  assert.equal((await post(scene('/cover'), { jpeg: null })).status, 200);
  assert.equal((await ask(scene('/cover'))).status, 404);
});

test('the settings: what is kept, where, and what runs now', async () => {
  assert.deepEqual((await json('/api/settings')).body, { scenes: 1, busy: { scenes: 0, lenses: 0, installs: 0 }, folder: home.scenes, home: home.folder });
  assert.equal((await post('/api/settings', { lenses: {} })).status, 404, 'a lens has no settings of this computer');
});

test('the lenses there are, each its own file as the library lists it', async () => {
  const lenses = (await json('/api/lenses')).body as { id: string; kind: string; state: string; card: { title: string }; origin: string; build: string }[];
  const film = lenses.find(lens => lens.id === FILM)!;
  assert.deepEqual([film.kind, film.state, film.card.title, film.origin, film.build.length, 'model' in film, 'on' in film], ['lens', 'built', 'Film', 'installed', 64, false, false]);
  assert.ok(lenses.every(lens => lens.kind === 'lens'));
});

test('a lens run on a scene: the review first, where it has none, then its lens, its AI and its focus; its layers are the scene\'s: whole from the scene, cut down in the list', async () => {
  assert.deepEqual((await post(scene('/lenses'), { lens: 'jacklings/nothing', model: 'fake/big' })).body, { error: 'There is no lens "jacklings/nothing".' });
  const shape = 'A lens run is { "lens": its id, "model": the AI that runs it, "focus"?: what it should focus on }.';
  for (const wrong of [{ lens: FILM }, { lens: FILM, model: ' ' }, { lens: FILM, model: 'fake/big', focus: 3 }, { lens: FILM, model: 'fake/big', wish: 'Short.' }, []])
    assert.deepEqual((await post(scene('/lenses'), wrong)).body, { error: shape }, JSON.stringify(wrong));
  assert.deepEqual((await post(scene('/lenses'), { lens: FILM, model: 'fake/big', focus: 'x'.repeat(501) })).body, { error: 'A focus is at most 500 letters.' });
  assert.deepEqual((await post(scene('/lenses'), { lens: FILM, model: 'fake/small', focus: ' Short. ' })).body, { ok: true });
  await until(async () => (await json(scene('/layers'))).body.layers.length === 2 && !(await json(scene('/layers'))).body.working, 'reviewed, and its film cut');
  assert.equal((await json('/api/settings')).body.busy.lenses, 0, 'no lens works on a scene now');
  recorder.scenes.working.set(ID, { lens: FILM, title: 'Film' });
  assert.equal((await json('/api/settings')).body.busy.lenses, 1, 'a lens works on a scene');
  recorder.scenes.working.delete(ID);
  const { layers, makings, working } = (await json(scene('/layers'))).body;
  assert.deepEqual([layers.map((layer: { lens: string }) => layer.lens), working], [[REVIEW, FILM], null]);
  assert.deepEqual([wordsOf(layers).name, layers[1].shows.film.shots.length, !!layers[1].data], ['One look', 1, true]);
  assert.deepEqual([layers[0].made.model, 'focus' in layers[0].made, layers[1].made.model, layers[1].made.focus], ['fake/big', false, 'fake/small', 'Short.'], 'the review on the usual AI; the lens with the run that made it');
  assert.deepEqual([makings[REVIEW].usage.paid, makings[REVIEW].calls.length, makings[REVIEW].dropped], ['api', layers[0].shows.chapters.length + 2, 0]);
  const [listed] = (await json('/api/scenes')).body;
  assert.deepEqual(listed.layers.map((layer: { lens: string; data?: unknown; shows: object }) => [layer.lens, layer.data, Object.keys(layer.shows)]), [[REVIEW, undefined, ['words']], [FILM, undefined, ['film']]]);
  assert.ok(listed.film.seconds > 0 && recorder.scenes.posterWanted(listed.id));
  const bundle = await unpack(new Blob([new Uint8Array((await ask(scene('/file'))).data)]));
  assert.deepEqual(bundle.layers, layers);
  assert.ok(!JSON.stringify(bundle).includes('"cost"'));
});

test('a film from a file is the scene\'s film, as far as it fits the record; and a layer is taken away', async () => {
  const film = { title: 'Mine', shots: [{ shot: 'take', from: 1, to: said, seconds: 3, on: 1 }] };
  assert.deepEqual((await post(scene(`/layers/${FILM}`), { shows: { film: { shots: [{ shot: 'take', from: 9999, to: 9999, seconds: 3 }] } } })).body, { error: 'That is no film of this scene: none of its takes fit.' });
  assert.deepEqual((await post(scene(`/layers/${FILM}`), { shows: { film } })).body, { ok: true });
  const mine = (await json(scene('/layers'))).body.layers.find((layer: { lens: string }) => layer.lens === FILM);
  const lens = (await recorder.library.lens(FILM))!;
  assert.deepEqual([mine.shows.film.title, mine.made.model, mine.title, mine.build], ['Mine', undefined, lens.card.title, lens.build], 'it carries the film lens of this computer');
  assert.deepEqual((await post(scene(`/layers/${FILM}`), { shows: null })).body, { ok: true });
  assert.deepEqual((await json(scene('/layers'))).body.layers.map((layer: { lens: string }) => layer.lens), [REVIEW]);
  assert.equal((await post(scene('/layers/..%2F..%2Fx'), { shows: null })).status, 404);
  assert.deepEqual((await post(scene(`/layers/${FILM}`), {})).body, { error: 'What does it show?' });
  assert.equal((await json('/api/setup/constructor/providers')).status, 200);
});

test('a scene brought in from a file keeps its jacklings and its layers', async () => {
  const bundle = await unpack(new Blob([new Uint8Array((await ask(scene('/file'))).data)]));
  const other = 'k7pm2xq9ftf', member = { ...bundle.jacklings[0]!, more: 'not known' };
  const file = Buffer.from(await (await pack({ ...bundle, about: { ...bundle.about, id: other }, jacklings: [member] })).arrayBuffer());
  const brought = await json('/api/scenes/import', { method: 'POST', body: file });
  assert.deepEqual(brought.body, { id: other });
  assert.deepEqual(JSON.parse(readFileSync(join(home.scenes, other, 'jacklings.json'), 'utf8')), bundle.jacklings, 'only what a member holds is kept');
  const one = (await json(`/api/scenes/${other}`)).body;
  assert.deepEqual([one.jacklings, one.about.state], [bundle.jacklings, 'done']);
  assert.deepEqual((await json('/api/scenes')).body.find((listed: { id: string }) => listed.id === other).models, ['fake/big']);
  const again = await unpack(new Blob([new Uint8Array((await ask(`/api/scenes/${other}/file`)).data)]));
  assert.deepEqual([again.jacklings, again.layers], [bundle.jacklings, bundle.layers]);
  assert.deepEqual((await json('/api/scenes/import', { method: 'POST', body: 'no scene' })).body, { error: 'This is no scene.' });
  assert.equal((await post(`/api/scenes/${other}/resume`, { minutes: 2 })).status, 404, 'a scene that is over does not go on');
  assert.deepEqual((await post(`/api/scenes/${other}/stop`)).body, { error: 'The scene is not going.' });
  assert.deepEqual((await post(`/api/scenes/${other}/delete`)).body, { ok: true });
  assert.equal((await json(`/api/scenes/${other}`)).status, 404);
});

test('stages of one\'s own: lent, listed with where they come from, watched, shared as a file, installed from one and removed; a lent one only goes with its lending', async () => {
  const folder = join(realpathSync(folderOf({ 'meadow/stage.ts': MEADOW })), 'meadow');
  const held = await lent({ port: serving.port, pid: process.pid, token }, [folder], () => {});
  const listedAs = async (id: string) => ((await json('/api/stages')).body as { id: string; origin: string; folder?: string; state: string; error: string | null; build: string; card: { title: string }; sdk: string; newerSdk: boolean }[]).find(one => one.id === id);
  const mine = (await listedAs('local/meadow'))!;
  assert.deepEqual([mine.origin, mine.folder, mine.state, mine.error, mine.sdk, mine.newerSdk], ['lent', folder, 'built', null, recorder.library.sdk, false]);
  assert.equal((await post('/api/stages/import', { folder })).status, 404, 'a folder is lent, not imported');
  assert.equal((await post('/api/stages/local/meadow/build')).status, 404, 'it is built on every save');
  writeFileSync(join(folder, 'stage.ts'), MEADOW.replace('usual: 10,', 'usual: ,'));
  await until(async () => (await listedAs('local/meadow'))?.state === 'broken', 'the save is noticed, as the folder is watched');
  const broken = (await listedAs('local/meadow'))!;
  assert.match(broken.error!, /^stage\.ts:\d+:\d+: /);
  assert.deepEqual([broken.build, broken.card.title], [mine.build, 'Meadow'], 'the last good build stays');
  writeFileSync(join(folder, 'stage.ts'), MEADOW);

  const shared = await ask('/api/stages/local/meadow/file?as=mia/meadow&version=2');
  assert.match(String(shared.headers['content-disposition']), /meadow\.jackstage/);
  assert.deepEqual([(await fromFile(new Blob([new Uint8Array(shared.data)]))).manifest.id, (await fromFile(new Blob([new Uint8Array(shared.data)]))).manifest.version], ['mia/meadow', 2]);
  assert.match((await json('/api/lenses/install', { method: 'POST', body: shared.data })).body.error, /This is no lens/);
  const installed = (await json('/api/stages/install', { method: 'POST', body: shared.data })).body;
  assert.deepEqual([installed.id, installed.origin, installed.version], ['mia/meadow', 'installed', 2]);
  assert.deepEqual((await json('/api/stages/install', { method: 'POST', body: 'nothing' })).body, { error: 'This is no stage and no lens.' });
  assert.equal((await json('/api/stages/mia/meadow')).body.card.title, 'Meadow');
  assert.equal((await json('/api/stages/mia/meadow/file?as=tom/meadow&version=1')).body.error, 'mia/meadow is not written on this computer: only a stage or a lens lent from a project is published.');
  assert.equal((await ask('/api/stages/mia/meadow/file')).status, 200, 'as it is, it is served');
  assert.equal((await json('/api/stages/local/meadow/file?as=tom/meadow')).body.error, 'local/meadow is published under an author\'s id, author/name, not local\'s, and a version from 1 on: not tom/meadow v0.');
  assert.deepEqual((await post('/api/stages/mia/meadow/remove')).body, { ok: true });
  assert.match((await post('/api/stages/local/meadow/remove')).body.error, /is lent from .*: it goes when that ends/);
  held.end();
  await until(async () => !await listedAs('local/meadow'), 'gone with its lending');
  assert.deepEqual([...new Set((await json('/api/stages')).body.map((one: { origin: string }) => one.origin))], ['installed']);
  assert.ok(existsSync(join(folder, 'stage.ts')), 'the folder is the person\'s own');
});

test('a project made names no author; lent, it says what it uses and what is missing; the JackPacks written in it are listed while lent, and served packed', async () => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'projects-'))), folder = join(parent, 'yards'), about = () => JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  assert.deepEqual((await post('/api/projects', { name: 'yards', parent })).body, { folder });
  assert.deepEqual([about().jacklings, about().workspaces], [{ jackpacks: ['@jacklings/body', '@jacklings/nature', '@jacklings/orientation'] }, ['jackpacks/*']]);
  assert.equal((await post('/api/projects/author', { folder, author: 'tom' })).status, 404);

  const thing = (name: string) => `export const ${name} = Object.defineProperties(() => made, { name: { value: '${name}' }, kind: { value: 'thing' }, about: { value: 'A ${name}.' } });
const made = { kind: 'thing', name: '${name}', about: 'A ${name}.', what: 'block', brings: [], maker: ${name} };
`;
  const traits = (name: string) => [{ kind: 'thing', name, about: `A ${name}.` }];
  const farming = folderOf({ 'package.json': JSON.stringify({ name: '@ann/farming', version: '2.0.0', description: 'Fields.', type: 'module', exports: './index.js', jacklings: { traits: traits('field') } }), 'index.js': thing('field') });
  const { file } = await packedJackPack(farming, 2);
  const farmingSaid = { name: '@ann/farming', version: 2, card: { title: '@ann/farming', about: 'Fields.', cover: null }, traits: traits('field') };
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ ...about(), dependencies: { '@ann/farming': 'file:added/@ann/farming/2.tgz' }, devDependencies: {}, jacklings: { jackpacks: ['@ann/farming'] } }));
  mkdirSync(join(folder, 'added', '@ann', 'farming'), { recursive: true });
  writeFileSync(join(folder, 'added', '@ann', 'farming', '2.tgz'), file);

  const fences = join(folder, 'jackpacks', 'fences');
  mkdirSync(fences, { recursive: true });
  writeFileSync(join(fences, 'package.json'), JSON.stringify({ name: '@tom/fences', description: 'Fences.', type: 'module', exports: './index.js', jacklings: { traits: [] } }));
  writeFileSync(join(fences, 'index.js'), thing('fence'));
  const lines: object[] = [], held = await lent({ port: serving.port, pid: process.pid, token }, [folder], line => lines.push(line));
  await until(async () => ((await json('/api/jackpacks')).body as { id: string; state: string }[]).some(one => one.id === '@tom/fences' && one.state === 'built'), 'the JackPack written in it is listed, built');
  const [listed] = (await json('/api/jackpacks')).body as { builtAt: number }[];
  assert.deepEqual(listed, { id: '@tom/fences', kind: 'jackpack', origin: 'lent', folder: fences, state: 'built', error: null, builtAt: listed!.builtAt, version: 1, card: { title: '@tom/fences', about: 'Fences.', cover: false }, traits: traits('fence') });
  await until(() => lines.some(line => 'project' in line), 'the project is told');
  assert.deepEqual(lines.find(line => 'project' in line), { project: folder, installed: false, behind: false, missing: ['@ann/farming', '@tom/fences'], uses: [{ name: '@ann/farming', from: 'file', wants: 'file:added/@ann/farming/2.tgz', installed: false, jackpack: farmingSaid }] },
    'the one added is used, known by its file before it is installed');

  const packed = await ask('/api/jackpacks/@tom/fences/file');
  assert.match(String(packed.headers['content-disposition']), /"tom-fences-v1\.jackpack"/);
  assert.deepEqual(await jackpackOf(new Blob([new Uint8Array(packed.data)])), { name: '@tom/fences', version: 1, card: { title: '@tom/fences', about: 'Fences.', cover: null }, traits: traits('fence') }, 'as its package.json says');
  assert.deepEqual((await ask('/api/jackpacks/@tom/fences/file')).data, packed.data, 'packed again, the same bytes');
  assert.equal((await jackpackOf(new Blob([new Uint8Array((await ask('/api/jackpacks/@tom/fences/file?version=2')).data)]))).version, 2, 'as the version it is published as');
  for (const given of ['as=tom/fences', 'as=tom/fences&version=2'])
    assert.deepEqual(await json(`/api/jackpacks/@tom/fences/file?${given}`), { status: 400, body: { error: OWN_NAME } });
  assert.equal((await ask('/api/jackpacks/@ann/farming/file')).status, 404, 'one added is used, not written here: the library has none but those written');
  assert.equal((await ask('/api/jackpacks/@tom/fences')).status, 404, 'only its file is asked of it');
  held.end();
  await until(async () => !((await json('/api/jackpacks')).body as unknown[]).length, 'it goes with its lending');
});

test('lenses of one\'s own: lent, run on a scene, shared as a file, installed from one and removed', async () => {
  const folder = join(realpathSync(folderOf({ 'count/lens.ts': COUNT })), 'count');
  const held = await lent({ port: serving.port, pid: process.pid, token }, [folder], () => {});
  const listed = (await json('/api/lenses')).body.find((lens: { id: string }) => lens.id === 'local/count');
  assert.deepEqual([listed.card.title, listed.origin, listed.state], ['Count', 'lent', 'built']);
  assert.deepEqual((await post(scene('/lenses'), { lens: 'local/count', model: 'fake/big' })).body, { ok: true });
  await until(async () => (await json(scene('/layers'))).body.layers.some((layer: { lens: string }) => layer.lens === 'local/count'), 'the lines are counted');
  const shared = await ask('/api/lenses/local/count/file?as=mia/count&version=1');
  assert.match(String(shared.headers['content-disposition']), /count\.jacklens/);
  assert.match((await json('/api/stages/install', { method: 'POST', body: shared.data })).body.error, /This is no stage/);
  const installed = (await json('/api/lenses/install', { method: 'POST', body: shared.data })).body;
  assert.deepEqual([installed.id, installed.kind, installed.origin], ['mia/count', 'lens', 'installed']);
  assert.deepEqual((await post('/api/lenses/mia/count/remove')).body, { ok: true });
  held.end();
  await until(async () => !(await json('/api/lenses')).body.some((lens: { id: string }) => lens.id.endsWith('/count')), 'gone with its lending');
  await post(scene('/layers/local/count'), { shows: null });
});

test('a scene is started on a stage by its id, stopped, and deleted once all that follows its end is done; forgetting takes every scene', async () => {
  const { body } = await post('/api/scenes', { stage: GARDEN, lenses: [FILM, 'jacklings/looking'].map(lens => ({ lens, model: 'fake/big' })), settings: { minutes: 3, size: 'small' }, cast: [{ role: 'jackling', model: 'fake/big', prompt: '', count: 1, names: ['Mila'] }] });
  assert.match(body.id, /^[a-z0-9]{11}$/);
  await until(async () => (await json(`/api/scenes/${body.id}?from=0`)).body.record.some((line: { type: string }) => line.type === 'act'), 'its jackling looks around');
  const going = (await json(`/api/scenes/${body.id}`)).body;
  assert.deepEqual([going.about.state, going.jacklings[0].model, going.jacklings[0].name, (await json('/api/settings')).body.busy.scenes], ['recording', 'fake/big', 'Mila', 1], 'its actor names it, and it is busy recording');
  assert.deepEqual((await post(`/api/scenes/${body.id}/delete`)).body, { error: 'End the scene first.' });
  assert.deepEqual((await post('/api/forget', { what: 'scenes' })).body, { error: 'End the scenes that are live first.' });
  assert.deepEqual((await post(`/api/scenes/${body.id}/lenses`, { lens: FILM, model: 'fake/big' })).body, { error: 'The scene is live.' });
  assert.deepEqual((await post(`/api/scenes/${body.id}/stop`)).body, { ok: true });
  await until(() => !recorder.live(body.id), 'its jackling says goodbye after the play, and the visitor comes and leaves');
  await recorder.finished(body.id);
  const over = (await json(`/api/scenes/${body.id}`)).body;
  assert.deepEqual([over.about.state, over.about.ended, over.about.layers.length], ['done', { why: 'The visitor left.', by: 'stage' }, 3]);
  assert.deepEqual((await post('/api/forget', { what: 'scenes' })).body, { ok: true });
  assert.deepEqual((await json('/api/scenes')).body, []);
  assert.ok(existsSync(home.token));
});

test('a scene ended by hand is over at once, whatever phase runs, and says so', async () => {
  const { body } = await post('/api/scenes', { stage: GARDEN, lenses: [], settings: { minutes: 3, size: 'small' } });
  await until(async () => (await json(`/api/scenes/${body.id}?from=0`)).body.record.some((line: { type: string }) => line.type === 'act'), 'its jackling looks around');
  assert.deepEqual((await post(`/api/scenes/${body.id}/end`)).body, { ok: true });
  assert.equal(recorder.live(body.id), false);
  await recorder.finished(body.id);
  assert.deepEqual((await json(`/api/scenes/${body.id}`)).body.about.ended, { why: 'Ended by hand.', by: 'hand' });
  assert.deepEqual((await post(`/api/scenes/${body.id}/end`)).body, { error: 'The scene is not going.' });
  assert.deepEqual((await post(`/api/scenes/${body.id}/delete`)).body, { ok: true });
});

test('where what follows a scene breaks, that is said, and the recorder goes on', async t => {
  const { body } = await post('/api/scenes', { stage: GARDEN, lenses: [], settings: { minutes: 3, size: 'small' } });
  const broken = t.mock.method(recorder.library, 'lenses', async () => { throw new Error('The disk is full.'); });
  await post(`/api/scenes/${body.id}/end`);
  assert.deepEqual(await recorder.finished(body.id), {});
  broken.mock.restore();
  assert.deepEqual((await json('/api/scenes')).body.map((one: { id: string }) => one.id), [body.id]);
  assert.deepEqual((await post(`/api/scenes/${body.id}/delete`)).body, { ok: true });
});
