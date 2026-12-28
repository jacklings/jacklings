// A scene with minds: each jackling's mind gets its stage's tools through the doors and nothing else, and what it does are lines of the record.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatOf, restsAt } from '@jacklings/record';
import { REFUSED } from '@jacklings/host';
import { aisOf, answeredObject, Doors, heldTime, populate, Scene, type MindKind, type Waking } from '../src/index.ts';
import { local, mcp, toolsAt } from '../src/minds/local.ts';
import { createServer } from 'node:http';
import pond, { frogs } from './pond/stage.ts';

const wakings: Waking[] = [];

const fake: MindKind = {
  title: 'Fake', about: '', site: '', noOwnTools: { how: '', shown: '' },
  setup: async () => ({ there: true }),
  providers: async () => [{ id: 'fake', title: 'Fake', models: [{ id: 'small', title: 'Small', about: '', usual: false }, { id: 'big', title: 'Big', about: '', usual: true }] }],
  wake(waking) {
    wakings.push(waking);
    let ended = false;
    const turn = async (told: string) => {
      waking.transcript(JSON.stringify({ told }));
      if (waking.model === 'mute') return;
      if (!waking.tools) {
        waking.used?.({ input: 7, cached: 0, output: 3, paid: 'api' });
        waking.writes(`You asked: ${told}`);
        return waking.stopped();
      }
      waking.thinks('I should look.');
      const names = (await toolsAt(waking.tools)).map(tool => tool.name);
      const seen = await mcp(waking.tools, 'tools/call', { name: 'look', arguments: {} });
      if (ended) return;
      waking.writes(`${names.length} tools. ${seen.content[0].text}`);
      waking.used?.({ input: 10, cached: 2, output: 4, paid: 'subscription' });
      waking.stopped();
    };
    setImmediate(() => void turn(waking.brief));
    return { tell: text => void turn(text), end: () => { ended = true; } };
  },
};
const loggedOut = async () => { throw new Error('Not logged in.'); };
const coding = { argv: ['fake-code'] }, programs = { install: () => assert.fail('installed') };
const ais = aisOf({
  fake: { ...fake, terminal: () => coding },
  gone: { ...fake, providers: loggedOut },
  missing: { ...fake, terminal: () => coding, setup: async () => ({ there: false }), providers: loggedOut },
}, { programs });

test('every AI says whether it can think now, or why not, with the models it offers; the usual model is the first ready one\'s', async () => {
  assert.deepEqual((await ais.available()).map(one => [one.kind, one.ready, one.why, one.providers.length]),
                   [['fake', true, undefined, 1], ['gone', false, 'Not logged in.', 0], ['missing', false, 'not installed', 0]]);
  assert.equal(await ais.usualModel(), 'fake/big');
});

test('an AI from npm is installed with npm where Node.js is there; where it is not, it needs it, installed or not', async () => {
  const installed: string[] = [], fromNpm = { ...fake, npmPackage: '@maker/coder', setup: async () => ({ there: false }), providers: loggedOut };
  const node = (there: boolean) => ({ state: async () => ({ there, enough: there, least: '24', installs: true, site: 'https://nodejs.org' }) });
  const world = { programs: { install: async (npmPackage: string) => { installed.push(npmPackage); } } };
  await aisOf({ coder: fromNpm }, { ...world, node: node(true) }).install('coder');
  assert.deepEqual(installed, ['@maker/coder']);
  const without = aisOf({ coder: fromNpm, own: { ...fake, setup: async () => ({ there: false }), providers: loggedOut } }, { ...world, node: node(false) });
  await assert.rejects(without.install('coder'), /^Error: Installing Fake needs Node\.js\.$/);
  await assert.rejects(without.install('own'), /^Error: Jacklings does not install Fake/);
  assert.deepEqual((await without.available()).map(one => [one.kind, one.why]), [['coder', 'needs Node.js'], ['own', 'not installed']]);
});

test('an AI with a coding program says how a terminal starts it, once it is installed', async () => {
  assert.deepEqual((await ais.available()).map(one => [one.kind, one.terminal]), [['fake', coding], ['gone', undefined], ['missing', undefined]]);
});

test('an AI with a desktop app offers it when an app of this computer opens its link, ready or not', async () => {
  const app = (scheme: string) => ({ title: 'Fake', url: `${scheme}://new`, folder: 'folder' });
  const opens = async (link: string) => link.startsWith('handled:');
  const apps = aisOf({ fake: { ...fake, app: app('handled') }, gone: { ...fake, providers: loggedOut, app: app('handled') },
                       unknown: { ...fake, app: app('unknown') }, none: fake }, { programs, opens });
  assert.deepEqual((await apps.available()).map(one => [one.kind, one.app]),
                   [['fake', app('handled')], ['gone', app('handled')], ['unknown', undefined], ['none', undefined]]);
});

test('each jackling\'s mind is briefed with what it knows, in the record too, acts through the doors, and all it does is recorded', async () => {
  const doors = new Doors();
  await doors.open();
  const scene = new Scene(pond, { seed: 3, params: frogs(2, { minutes: 0, epilogue: false }, 'fake/small'), began: Date.UTC(2026, 10, 28, 9) });
  const transcript: string[] = [], troubles: string[] = [];
  populate(scene, ais, doors.let(scene), { transcript: line => transcript.push(line), trouble: text => troubles.push(text) });
  scene.start();
  const rests = () => [1, 2].filter(who => restsAt(scene.lines, scene.lines.length - 1, who)).length;
  await new Promise<void>(resolve => scene.listeners.push({ line: () => { if (rests() === 2) resolve(); } }));
  const [first] = wakings;
  assert.equal(first!.model, 'small');
  assert.match(first!.knows, /^You are a frog at a pond\. 60 min are left\.$/);
  assert.match(first!.brief, /^Live\.\nYou are frog 1, at 1\. The lily is at 7\.$/, 'what the stage told it first, and what it senses');
  assert.match(first!.tools!, /^http:\/\/127\.0\.0\.1:\d+\/mcp\/[0-9a-f]{24}\/1$/);
  const tools = Object.keys(pond.verbs({})).length, seen = scene.stage.senses!(1);
  assert.deepEqual(chatOf(scene.lines, 1).map(({ line }) => [line.type, line.type === 'act' ? line.tool : line.text]),
    [['told', first!.knows], ['told', 'Live.'], ['told', seen], ['think', 'I should look.'], ['act', 'look'], ['told', seen], ['write', `${tools} tools. ${seen}`]], 'the stage\'s tools and wait, without croak');
  assert.ok(restsAt(scene.lines, scene.lines.length - 1, 2), 'it rests after what it wrote');
  assert.deepEqual(scene.usage, { 1: { input: 10, cached: 2, output: 4 }, 2: { input: 10, cached: 2, output: 4 } }, 'what it used is kept beside the record');
  assert.equal(transcript.length, 2);
  assert.match(transcript[0]!, /^\{"who":\d,"line":\{"told":"Live\.\\nYou are frog \d, at \d\. The lily is at 7\."\}\}\n$/);
  assert.equal((await fetch(first!.tools!.replace(/\/mcp\/[0-9a-f]+/, '/mcp/000000000000000000000000'), { method: 'POST', body: '{}' })).status, 404);

  scene.end('Ended by hand.');
  assert.deepEqual(troubles, []);
  doors.close();
});

test('a role whose model names no mind there is wakes nobody, and that is said', async () => {
  const scene = new Scene(pond, { params: frogs(1, { minutes: 0 }, 'nobody/x') }), troubles: string[] = [];
  populate(scene, ais, () => '', { trouble: text => troubles.push(text) });
  scene.start();
  await new Promise(resolve => setTimeout(resolve, 10));
  scene.end('Ended by hand.');
  assert.deepEqual(troubles, ['There is no mind "nobody" (the model of jackling 1 is "nobody/x").\n']);
});

test('one question to an AI gives what it wrote, and what it used; one that says nothing for too long is late', async () => {
  const used: unknown[] = [];
  assert.equal(await ais.ask('fake/small', 'Ready?', { used: usage => used.push(usage) }), 'You asked: Ready?');
  assert.deepEqual(used, [{ input: 7, cached: 0, output: 3, paid: 'api' }]);
  await assert.rejects(ais.ask('fake/mute', 'Ready?', { quiet: 30 }), new Error(REFUSED.late));
  await assert.rejects(ais.ask('fake/mute', 'Ready?', { most: 30 }), new Error(REFUSED.late));
  await assert.rejects(ais.ask('nobody/x', 'Ready?'), (error: Error) => error.message === REFUSED.none && error.cause === 'There is no mind "nobody".');
});

test('the object an AI answered with: around text, among other written pieces, braces in strings and in prose', () => {
  assert.deepEqual(answeredObject('Here it is:\n{"name": "A {curly} name"}\nDone.'), { name: 'A {curly} name' });
  assert.deepEqual(answeredObject('{"name": "first"}\n\n{"name": "fixed"}'), { name: 'fixed' }, 'of equals, the later: a correction');
  assert.deepEqual(answeredObject('{"name": "real", "seen": []}\n\nA mark looks like {"behaviour": "x"}.'), { name: 'real', seen: [] }, 'not a smaller example after it');
  assert.deepEqual(answeredObject('I keep {braces open, it\'s fine. Here:\n{"name": "x"}'), { name: 'x' }, 'a stray brace before it');
  assert.deepEqual(answeredObject('{"name": "the one"}\n\nNote: I marked {line 3} as a chance.'), { name: 'the one' });
  assert.deepEqual(answeredObject('```json\n{"a": {"b": "\\"}"}}\n```'), { a: { b: '"}' } });
  assert.throws(() => answeredObject('I cannot review this.'), SyntaxError);
});

test('a local AI is there only where its address answers a list of models, not where another server answers', async () => {
  const answers = [{ status: 404, body: { error: 'Not found' } }, { status: 200, body: { data: [{ id: 'm' }] } }];
  let answer = answers[0]!;
  const server = createServer((_, response) => response.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.body)));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  const ai = local('fake', 'Fake', `http://127.0.0.1:${port}/v1`, 'https://example.org');
  try {
    assert.deepEqual(await ai.setup(), { there: false });
    answer = answers[1]!;
    assert.deepEqual(await ai.setup(), { there: true, account: '1 model ready' });
  } finally {
    server.close();
  }
});

test('a mind is never ended while its scene goes on: one that died or left keeps its session, to be told more when it is back; all end with the scene', async () => {
  const ended: number[] = [], woken: number[] = [];
  const keeping: MindKind = { ...fake, wake(waking) {
    const who = Number(waking.tools!.split('/').at(-1));
    woken.push(who);
    return { tell: () => {}, end: () => void ended.push(who) };
  } };
  const time = heldTime(), scene = new Scene(pond, { time, params: frogs(3, { minutes: 0, comesBack: false }, 'keeping/x') });
  populate(scene, aisOf({ keeping }, { programs }), who => `http://nowhere/${who}`);
  scene.start();
  time.pass(0);
  await scene.act(1, 'drown', {});
  await scene.act(2, 'leave', {});
  time.pass(0);
  assert.deepEqual([woken, ended, scene.present().map(({ id }) => id)], [[1, 2, 3], [], [3]]);
  scene.end('Ended by hand.');
  assert.deepEqual(ended, [1, 2, 3]);
});
