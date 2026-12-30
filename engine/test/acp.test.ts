// The ACP mind, against a fake ACP agent (fake-acp.mjs).
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Spent, Waking } from '../src/index.ts';
import { acp, type Speaker } from '../src/minds/acp.ts';
import { programsIn } from '../src/programs.ts';

const programs = programsIn(mkdtempSync(join(tmpdir(), 'ais-')));
const speaker: Speaker = {
  title: 'Fake', about: '', site: '', program: join(import.meta.dirname, 'fake-acp.mjs'), args: [],
  account: 'Fake', paid: 'subscription', maker: model => (model === 'big' ? { id: 'huge', title: 'Huge' } : { id: 'fake', title: 'Fake' }),
  noOwnTools: { how: 'It has none.', shown: '' }, calls: call => (call?.name === 'mcp' ? call.args : null), stays: ['mcp'],
  bare: ({ knows }) => ({ meta: { fake: { knows } } }),
};
const fake = acp(speaker, programs);

async function tools(): Promise<{ url: string; close: () => void }> {
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const { id, method } = JSON.parse(body);
    response.end(JSON.stringify({ jsonrpc: '2.0', id, result: method === 'tools/list' ? { tools: [{ name: 'look' }] } : {} }));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, close: () => server.close() };
}

function wake(more: Partial<Waking>, kind = fake): Promise<{ thought: string[]; written: string[]; failed: string[]; used: Spent[] }> {
  return new Promise(resolve => {
    const heard = { thought: [] as string[], written: [] as string[], failed: [] as string[], used: [] as Spent[] };
    const mind = kind.wake({
      model: '', knows: '', brief: '', folder: mkdtempSync(join(tmpdir(), 'acp-')), ...more,
      thinks: text => heard.thought.push(text), writes: text => heard.written.push(text), failed: text => heard.failed.push(text),
      transcript: () => {}, used: usage => heard.used.push(usage), stopped: () => { mind.end(); resolve(heard); },
    });
  });
}

test('its models are the ones its session offers, by their makers', async () => {
  const providers = await fake.providers();
  assert.deepEqual(providers.map(provider => [provider.id, provider.models.map(model => [model.id, model.title, model.usual])]),
                   [['fake', [['small', 'Small', true]]], ['huge', [['big', 'Big', false]]]]);
});

test('it may use the stage\'s tools and nothing else, and is heard whole', async () => {
  const stage = await tools();
  const heard = await wake({ brief: 'Live!', tools: stage.url });
  stage.close();
  assert.deepEqual(heard.thought, ['I should look around.']);
  assert.deepEqual(heard.written, ['Allowed: world: look']);
  assert.deepEqual(heard.used, [{ input: 120, cached: 50, output: 30, cost: 0.02, paid: 'subscription' }]);
});

test('one that runs a tool of its own is stopped', async () => {
  const heard = await wake({ brief: 'use your shell' });
  assert.equal(heard.failed[0], 'Fake used a tool of its own (shell), and was stopped.\n');
  assert.deepEqual(heard.written, []);
});

test('one that is gone before it is answered breaks nothing: that it ended is said', async () => {
  const broke: string[] = [], heard = await wake({ brief: 'leave', broke: why => broke.push(why) });
  assert.deepEqual(heard.failed, ['Fake ended.\n']);
  assert.equal(broke[0], 'Its program ended with code 0.');
});

test('it knows what it is told to know, as the chosen model', async () => {
  const heard = await wake({ brief: 'who are you?', knows: 'the island', model: 'big' });
  assert.deepEqual(heard.written, ['I know: the island. I am big.']);
});

test('an AI runs with our environment and what it is given, but none of our secrets', async () => {
  process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN = 'secret';
  process.env.SOME_PROVIDER_API_KEY = 'its key';
  try {
    const shown = 'console.log(JSON.stringify([process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN ?? null, process.env.SOME_PROVIDER_API_KEY, process.env.GIVEN]))';
    const { out } = await programs.run(process.execPath, ['-e', shown], { env: { GIVEN: 'given' } });
    assert.deepEqual(JSON.parse(out), [null, 'its key', 'given']);
  } finally {
    delete process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
    delete process.env.SOME_PROVIDER_API_KEY;
  }
});
