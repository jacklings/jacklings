// The Studio: folders lent to the recorder for as long as a request holds them, and `jacklings studio` and
// `jacklings record` on the recorder that runs. They share the recorder, so each lends a stage of its own name, and
// what a test ran or lent ends with it.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import { serve, type Serving } from '../src/api.ts';
import { built, shared } from '@jacklings/pack';
import { lent } from '../src/client.ts';
import type { Change } from '../src/library.ts';
import { Recorder } from '../src/recorder.ts';
import type { Running } from '../src/serving.ts';
import { asker, endJacklings, fakeAis, folderOf, freshHome, jacklings, MEADOW, until } from './help.ts';

const home = freshHome();
let recorder: Recorder, serving: Serving, at: Running;
const { json, post } = asker(() => at);

before(async () => {
  recorder = await Recorder.open({ says: () => {}, home, ais: fakeAis().ais, browser: null });
  serving = await serve(recorder, 0);
  at = { port: serving.port, pid: process.pid, token: readFileSync(home.token, 'utf8').trim() };
});
const lendings: { end(): void }[] = [];
afterEach(() => {
  endJacklings();
  for (const held of lendings.splice(0)) held.end();
});
after(() => serving.stop('The test is over.'));

/** A project with a stage of this name. */
const project = (name: string) => realpathSync(folderOf({ 'package.json': '{}', [`stages/${name}/stage.ts`]: MEADOW }));
const listed = async () => ((await json('/api/stages')).body as { id: string; origin: string; folder?: string; state: string; card?: { title: string } }[]);
const listedAs = async (id: string) => (await listed()).find(one => one.id === id);

test('folders lent are listed as one\'s own while the request holds them: built on every save, and those that come or go are seen; and they are LOCAL\'s, beside an installed one of their name', async () => {
  const file = (await shared(await built({ folder: folderOf({ 'stage.ts': MEADOW.replace("title: 'Meadow'", "title: 'Installed'") }), id: 'mia/meadow' }))).file;
  assert.equal((await json('/api/stages/install', { method: 'POST', body: file })).status, 200);
  const folder = realpathSync(folderOf({ 'package.json': '{}', 'stages/meadow/stage.ts': MEADOW })), changes: Change[] = [], heard = (id: string, state: string) => changes.some(one => 'id' in one && one.id === id && one.state === state);
  assert.match((await lent(at, ['stages'], () => {}).catch((error: Error) => error.message)) as string, /Which folders\? Each by its whole path/);
  assert.match((await lent(at, [join(folder, 'nowhere')], () => {}).catch((error: Error) => error.message)) as string, /There is no folder/);
  const held = await lent(at, [folder], change => changes.push(change));
  lendings.push(held);
  await until(() => heard('local/meadow', 'built'), 'built at once');
  assert.deepEqual(await listedAs('local/meadow').then(one => [one?.origin, one?.folder, one?.card?.title]), ['lent', join(folder, 'stages', 'meadow'), 'Meadow']);

  writeFileSync(join(folder, 'stages', 'meadow', 'stage.ts'), MEADOW.replace('usual: 10,', 'usual: ,'));
  await until(() => heard('local/meadow', 'broken'), 'a save that does not build');
  assert.match(changes.flatMap(one => ('state' in one && one.state === 'broken' ? [one.error!] : [])).at(-1)!, /^stage\.ts:\d+:\d+: Unexpected ","/);
  assert.equal((await listedAs('local/meadow'))?.state, 'broken');
  assert.deepEqual(await listedAs('mia/meadow').then(one => [one?.origin, one?.card?.title]), ['installed', 'Installed'], 'the installed one of its name stays as it is');
  mkdirSync(join(folder, 'stages', 'pond'));
  writeFileSync(join(folder, 'stages', 'pond', 'stage.ts'), MEADOW.replace("title: 'Meadow'", "title: 'Pond'"));
  await until(() => heard('local/pond', 'built'), 'a stage folder that comes is taken');
  assert.equal((await listedAs('local/pond'))?.card?.title, 'Pond');
  mkdirSync(join(folder, 'more', 'meadow'), { recursive: true });
  writeFileSync(join(folder, 'more', 'meadow', 'stage.ts'), MEADOW);
  await until(() => changes.some(one => 'state' in one && one.state === 'refused' && one.folder === join(folder, 'more', 'meadow') && one.error.includes('is in')), 'a second meadow is not taken');
  rmSync(join(folder, 'stages', 'pond'), { recursive: true });
  await until(() => heard('local/pond', 'gone'), 'a stage folder that goes is gone');
  assert.equal(await listedAs('local/pond'), undefined);
  assert.match((await post('/api/stages/local/meadow/remove')).body.error, /is lent from .*: it goes when that ends/);

  held.end();
  await until(async () => !await listedAs('local/meadow'), 'given back');
  await post('/api/stages/mia/meadow/remove');
});

test('jacklings studio on the recorder that runs: what its project holds is lent while it runs, and given back when it is killed', async () => {
  const folder = project('hill'), { child, said } = jacklings(home.folder, ['studio', folder]);
  await until(() => said().includes('local/hill built'), 'the stage built, as the command says');
  assert.match(said(), new RegExp(`serves at http://127\\.0\\.0\\.1:${serving.port}/`));
  assert.equal((await listedAs('local/hill'))?.folder, join(folder, 'stages', 'hill'));
  child.kill('SIGKILL');
  await until(async () => !await listedAs('local/hill'), 'gone with the command');
});

test('jacklings studio lends what /api/lend lends: a folder that is no project and holds no stage or lens is refused', async () => {
  const folder = folderOf({ 'stages/meadow/stage.ts': MEADOW }), { said, ended } = jacklings(home.folder, ['studio', folder]);
  assert.equal(await ended, 1);
  assert.match(said(), new RegExp(`${folder} is no project \\(it has no package.json\\) and holds no stage.ts or lens.ts: lend a project, or a folder with a stage or a lens.`));
});

test('jacklings stages in a project, on the recorder that runs: its stages are listed with the others, lent only while it runs', async () => {
  const folder = project('dune'), { said, ended } = jacklings(home.folder, ['stages'], join(folder, 'stages'));
  assert.equal(await ended, 0);
  assert.match(said(), new RegExp(`local/dune +lent, from ${join(folder, 'stages', 'dune')}`));
  await until(async () => !await listedAs('local/dune'), 'given back when it ended');
});

test('jacklings studio without a folder lends the project it runs in', async () => {
  const folder = project('marsh'), { child, said } = jacklings(home.folder, ['studio'], join(folder, 'stages'));
  await until(() => said().includes('local/marsh built'), 'the stage built');
  assert.match(said(), new RegExp(`what is in ${folder} is lent to it`));
  child.kill('SIGKILL');
  await until(async () => !await listedAs('local/marsh'), 'gone with the command');
});

test('jacklings record, stopped: Ctrl+C stops the scene and what follows runs; again, or SIGTERM or SIGHUP, ends it all now', async () => {
  const folder = project('heath');
  writeFileSync(join(folder, 'long.json'), JSON.stringify({ stage: 'heath' }));
  const recording = async (): Promise<ReturnType<typeof jacklings>> => {
    const one = jacklings(home.folder, ['record', 'long.json'], folder);
    await until(() => one.said().includes('The stage starts'), 'the scene runs');
    return one;
  };
  const sceneOf = (said: string) => said.match(/The record is in .*\/(\w+)$/m)?.[1];
  const latest = async () => (await json('/api/scenes')).body[0] as { id: string; state: string };

  const stopped = await recording();
  stopped.child.kill('SIGINT');
  assert.equal(await stopped.ended, 0, stopped.said());
  assert.match(stopped.said(), /The scene is stopped: what follows its end runs\./);
  assert.ok(sceneOf(stopped.said()));

  for (const signal of ['SIGTERM', 'SIGHUP'] as const) {
    const ended = await recording();
    ended.child.kill(signal);
    assert.equal(await ended.ended, 1, ended.said());
    assert.notEqual((await latest()).state, 'recording', `${signal} stopped the scene`);
  }

  const twice = await recording();
  twice.child.kill('SIGINT');
  await until(() => twice.said().includes('The scene is stopped'), 'the first Ctrl+C is heard');
  twice.child.kill('SIGINT');
  assert.equal(await twice.ended, 1, twice.said());
  await until(async () => !await listedAs('local/heath'), 'its stage is given back');
});

test('jacklings lens <lens> <scene>: run on the recorder that runs, with the lenses of the project it runs in; what made nothing says why, there and after jacklings record', async () => {
  const lens = (make: string) => `import { lens } from '@jacklings/lens';\nexport default lens({ title: 'A lens', about: 'For a test.', makes: ['table'], make: ${make} });\n`;
  const folder = realpathSync(folderOf({
    'package.json': '{}', 'stages/glen/stage.ts': MEADOW, 'quick.json': JSON.stringify({ stage: 'glen', settings: { minutes: 0 }, lenses: ['local/blank', 'local/broken'].map(lens => ({ lens, model: 'fake/big' })) }),
    'lenses/count/lens.ts': lens("({ scene }) => ({ table: { title: 'Lines', columns: ['lines'], rows: [[String(scene.record.length)]] } })"),
    'lenses/blank/lens.ts': lens('() => ({})'),
    'lenses/broken/lens.ts': lens("() => { throw new Error('It breaks.'); }"),
  }));
  const recorded = jacklings(home.folder, ['record', 'quick.json'], folder);
  assert.equal(await recorded.ended, 0, recorded.said());
  assert.match(recorded.said(), /^local\/blank made nothing: What it made shows nothing\.$/m);
  assert.match(recorded.said(), /^local\/broken made nothing: The lens broke: It breaks\. \(lens\.ts:\d+\)$/m);
  const [id] = recorded.said().match(/The record is in .*\/(\w+)$/m)!.slice(1);
  assert.deepEqual((await json(`/api/scenes/${id}/layers`)).body.failed.map((one: { lens: string }) => one.lens).sort(), ['local/blank', 'local/broken'], 'no review: neither lens builds on it, and nothing asked for it');

  const unasked = jacklings(home.folder, ['lens', 'count', id!], folder);
  assert.equal(await unasked.ended, 1);
  assert.match(unasked.said(), /^Which AI runs it\?/m);
  const counted = jacklings(home.folder, ['lens', 'count', id!, '--model', 'fake/big', 'Only', 'lines.'], folder);
  assert.equal(await counted.ended, 0, counted.said());
  assert.match(counted.said(), /^Running local\/count on it, with fake\/big …\nlocal\/count:\nLines\nlines\n\d+$/m);
  assert.equal((await json(`/api/scenes/${id}/layers`)).body.layers.find((one: { lens: string }) => one.lens === 'local/count').made.focus, 'Only lines.');
  const broken = jacklings(home.folder, ['lens', 'broken', id!, '--model', 'fake/big'], folder);
  assert.equal(await broken.ended, 1);
  assert.match(broken.said(), /^local\/broken made nothing: The lens broke: It breaks\. \(lens\.ts:\d+\)$/m);
  const nowhere = jacklings(home.folder, ['lens', 'count', 'nope', '--model', 'fake/big'], folder);
  assert.equal(await nowhere.ended, 1);
  assert.match(nowhere.said(), /There is no scene "nope"/);
  await until(async () => !(await json('/api/lenses')).body.some((one: { id: string }) => one.id === 'local/count'), 'its lenses are given back');
});

test('an option a command does not take, or one without the value it needs, is refused in one sentence', async () => {
  for (const [args, why] of [
    [['record', 'quick.json', '--jacklings', '3'], 'jacklings record takes no --jacklings: it takes --set, --minutes, --model, --after, --no-wait.'],
    [['scenes', '--own'], 'jacklings scenes takes no --own.'],
    [['ai', 'key', 'fake', 'fake', '--nope'], 'jacklings ai key takes no --nope: it takes --forget.'],
    [['record', 'quick.json', '--model'], '--model of jacklings record needs a value:  --model <ai>/<model>'],
    [['record', 'quick.json', '--set', '--no-wait'], '--set of jacklings record needs a value:  --set key=value …'],
  ] as const) {
    const refused = jacklings(freshHome().folder, [...args]);
    assert.equal(await refused.ended, 1);
    assert.equal(refused.said().trim(), why);
  }
});

test('jacklings garage, its old name, still does the same, and the help says only the new one', async () => {
  const { said, ended } = jacklings(freshHome().folder, ['garage', project('heath')]);
  assert.equal(await ended, 1);
  assert.match(said(), /No recorder serves this computer/);
  const help = jacklings(freshHome().folder, ['help']);
  await help.ended;
  assert.match(help.said(), /jacklings studio \[folder\]/);
  assert.doesNotMatch(help.said(), /garage/i);
});

test('jacklings studio without a recorder that runs says so', async () => {
  const { said, ended } = jacklings(freshHome().folder, ['studio', project('fen')]);
  assert.equal(await ended, 1);
  assert.match(said(), /No recorder serves this computer: start the Jacklings app \(or, without it,  jacklings serve  in another terminal\)\./);
});

test('jacklings record <setup>: a scene started as the file says, --set and --model changed, on the recorder that runs, with a stage of the project it runs in, followed to its end', async () => {
  const folder = project('moor'), setup = (name: string, wish: unknown) => writeFileSync(join(folder, name), JSON.stringify(wish));
  setup('quick.json', { stage: 'moor', settings: { minutes: 5 }, cast: [{ role: 'jackling' }, { role: 'jackling', model: 'other/small' }], saving: 'high' });
  setup('wrong.json', { stage: 'moor', settings: { nope: 1 }, cast: [{ role: 'jackling', count: 0 }] });
  setup('odd.json', { stage: 'moor', seconds: 1 });
  const wrong = jacklings(home.folder, ['record', 'wrong.json'], folder);
  assert.equal(await wrong.ended, 1);
  assert.match(wrong.said(), /^This stage has no setting "nope"\.\nActor 1: Has a count of 0: a count is a whole number, 1 or more\./m);
  const odd = jacklings(home.folder, ['record', 'odd.json'], folder);
  assert.equal(await odd.ended, 1);
  assert.match(odd.said(), /^odd\.json: A start is \{ "stage", "settings", "cast", "saving", "minutes", "lenses", "after" \}: there is no "seconds"\.$/m);
  for (const [wish, why] of [
    [{ stage: 'moor', cast: { role: 'jackling' } }, 'The cast is a list.'], [{ stage: 'moor', settings: [] }, 'The settings are an object.'],
    [{ stage: 7 }, 'The stage is named by a text.'], [{ stage: 'moor', saving: 'lots' }, 'The saving is one of none, low, medium, high.'], [{ stage: 'moor', lenses: 'all' }, 'The lenses are a list of lens runs.'], [{ stage: 'moor', lenses: [{ lens: 'local/blank', model: 'fake/big' }, { lens: 'local/blank', model: 'fake/small' }] }, 'Each lens runs once after a scene.'], [[], 'A start is an object: { "stage", "settings", "cast", "saving", "minutes", "lenses", "after" }.'],
  ] as const) {
    setup('bad.json', wish);
    const bad = jacklings(home.folder, ['record', 'bad.json'], folder);
    assert.equal(await bad.ended, 1);
    assert.equal(bad.said().trim(), `bad.json: ${why}`);
  }

  const quick = jacklings(home.folder, ['record', 'quick.json', '--set', 'minutes=0', '--model', 'fake/big'], folder);
  assert.equal(await quick.ended, 0, quick.said());
  assert.match(quick.said(), /^\[0\] 0s The stage starts: moor$/m);
  const [id] = quick.said().match(/The record is in .*\/(\w+)$/m)!.slice(1);
  const { body } = await json(`/api/scenes/${id}`);
  assert.deepEqual([body.about.state, body.record[0].settings.minutes, body.record[0].cast.map((one: { model: string }) => one.model), body.record[0].saving], ['done', 0, ['fake/big', 'fake/big'], 'high']);
  await until(async () => !await listedAs('local/moor'), 'its stage is given back');
});
