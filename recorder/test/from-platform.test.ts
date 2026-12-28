// What is installed comes from the platform and stays up to date with it: the starter set, installed once at the first
// start, and each stage and lens installed, updated to its newest version there at every start, every while, and after
// a scene, never while one runs. A platform that cannot be reached is said, and what is here stays.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { serve } from '../src/api.ts';
import { Recorder } from '../src/recorder.ts';
import { asker, fakeAis, freshHome, NO_PLATFORM, releaseFiles, shippedAnswers, until } from './help.ts';

const GARDEN = 'jacklings/garden', LOOKING = 'jacklings/looking';
let platform: Server, address = '', newest = 3;
const files = new Map<number, Map<string, Buffer>>(), asked: string[] = [];

before(async () => {
  for (const version of [1, 3, 4]) files.set(version, new Map((await releaseFiles(version)).map(one => [one.id, one.file])));
  platform = createServer((request, response) => {
    asked.push(`${request.method} ${request.url} ${request.headers.authorization ?? ''}`.trim());
    const [, , id, version] = /^\/api\/(stages|lenses)\/(jacklings\/\w+)(?:\/(\d+)\/file)?$/.exec(request.url ?? '') ?? [];
    const json = (body: unknown) => response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    if (request.url === '/api/release') return json([{ shelf: 'stage', id: GARDEN, version: newest }, { shelf: 'lens', id: LOOKING, version: newest }]);
    if (id && version && files.get(Number(version))?.has(id)) return response.writeHead(200).end(files.get(Number(version))!.get(id));
    if (id && !version && files.get(newest)?.has(id)) return json({ id, version: newest });
    response.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Not here."}');
  });
  await new Promise<void>(listening => platform.listen(0, '127.0.0.1', listening));
  address = `http://localhost:${(platform.address() as AddressInfo).port}`;
});
after(() => {
  platform.close();
  process.env.JACKLINGS_PLATFORM = NO_PLATFORM;
});

/** A recorder of the home, served, started with the platform at `at`. */
async function started(home: ReturnType<typeof freshHome>, at: string) {
  process.env.JACKLINGS_PLATFORM = at;
  const recorder = await Recorder.open({ says: () => {}, home, ais: fakeAis(shippedAnswers(0)).ais, browser: null }), serving = await serve(recorder, 0);
  const token = readFileSync(home.token, 'utf8').trim();
  return { recorder, serving, ...asker(() => ({ port: serving.port, token })) };
}

type Json = (path: string) => Promise<{ body: any }>;
const listed = async (json: Json) =>
  [...(await json('/api/stages')).body, ...(await json('/api/lenses')).body].map((one: { id: string; origin: string; version: number }) => `${one.id} ${one.origin} v${one.version}`).sort();

/** A home with garden and looking of this version installed, its starter set installed once already. */
function homeWith(version: number) {
  const home = freshHome();
  mkdirSync(join(home.installed, 'jacklings'), { recursive: true });
  writeFileSync(join(home.installed, 'jacklings', 'garden.jackstage'), files.get(version)!.get(GARDEN)!);
  writeFileSync(join(home.installed, 'jacklings', 'looking.jacklens'), files.get(version)!.get(LOOKING)!);
  return home;
}

test('a first start that cannot reach the platform says so plainly, and the next start installs the starter set, without a token, once', async () => {
  newest = 3;
  asked.length = 0;
  const home = freshHome({ starterSet: false });
  const first = await started(home, NO_PLATFORM);
  await until(async () => (await first.json('/api/from-platform')).body.error, 'it tried');
  assert.deepEqual((await first.json('/api/from-platform')).body, { starterSet: false, error: `The stages and lenses Jacklings starts with could not be installed from the platform: The platform at ${NO_PLATFORM} cannot be reached. It is tried again later.` });
  assert.deepEqual(await listed(first.json), []);
  first.serving.stop('The test is over.');

  const second = await started(home, address);
  await until(async () => (await second.json('/api/from-platform')).body.starterSet, 'it installed them');
  assert.deepEqual(await listed(second.json), [`${GARDEN} installed v3`, `${LOOKING} installed v3`]);
  assert.deepEqual(asked, ['GET /api/release', `GET /api/stages/${GARDEN}/3/file`, `GET /api/lenses/${LOOKING}/3/file`, `GET /api/stages/${GARDEN}`, `GET /api/lenses/${LOOKING}`], 'asked as anyone may');
  assert.deepEqual((await second.post(`/api/stages/${GARDEN}/remove`)).body, { ok: true }, 'removable as any installed');
  second.serving.stop('The test is over.');

  asked.length = 0;
  const third = await started(home, address);
  await third.recorder.update();
  assert.deepEqual((await third.json('/api/from-platform')).body, { starterSet: true, error: null });
  assert.deepEqual([await listed(third.json), asked], [[`${LOOKING} installed v3`], [`GET /api/lenses/${LOOKING}`]], 'never installed again: what was removed stays removed');
  third.serving.stop('The test is over.');
});

test('what is installed is updated to its newest version on the platform at the start; one the platform cannot be asked for stays, and that is said', async () => {
  newest = 3;
  const home = homeWith(1);
  const away = await started(home, NO_PLATFORM);
  await away.recorder.update();
  assert.deepEqual((await away.json('/api/from-platform')).body, { starterSet: true, error: `The stages and lenses installed could not be updated from the platform: The platform at ${NO_PLATFORM} cannot be reached. Those here stay as they are; it is tried again later.` });
  assert.deepEqual(await listed(away.json), [`${GARDEN} installed v1`, `${LOOKING} installed v1`]);
  away.serving.stop('The test is over.');

  const there = await started(home, address);
  await there.recorder.update();
  assert.deepEqual([(await there.json('/api/from-platform')).body, await listed(there.json)], [{ starterSet: true, error: null }, [`${GARDEN} installed v3`, `${LOOKING} installed v3`]]);
  there.serving.stop('The test is over.');
});

test('while a scene runs, nothing is updated under it: it is, once the scene and its lenses are done', async () => {
  newest = 3;
  const { recorder, serving, post, json } = await started(homeWith(3), address);
  await recorder.update();
  newest = 4;
  const { body } = await post('/api/scenes', { stage: GARDEN, settings: { minutes: 3, size: 'small' }, cast: [{ role: 'jackling', model: 'fake/big', prompt: '', count: 1 }], lenses: [] });
  await recorder.update();
  assert.deepEqual(await listed(json), [`${GARDEN} installed v3`, `${LOOKING} installed v3`], 'not while it runs');
  await post(`/api/scenes/${body.id}/stop`);
  await until(async () => (await listed(json)).every(one => one.endsWith('v4')), 'updated after');
  assert.equal(JSON.parse(readFileSync(join(recorder.home.scenes, body.id, 'about.json'), 'utf8')).stage.version, 3, 'the scene names the version it ran on');
  serving.stop('The test is over.');
});
