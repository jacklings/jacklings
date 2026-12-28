// Claude Code itself, where it is installed, against a model of ours: which tools it offers the model, started as a jackling.
// It logs in nowhere: its folder is new, its key is no key, and its model's address is this computer.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { claude } from '../src/minds/claude.ts';
import { programsIn } from '../src/programs.ts';

const base = mkdtempSync(join(tmpdir(), 'claude-')), programs = programsIn(join(base, 'ais'));
const there = await programs.version('claude');

/** Not a tool: it stands in its lists where tools could be loaded later. */
const PLACEHOLDER = 'DeferredToolPlaceholder';

test('Claude Code offers its model no tools but the stage\'s', { skip: !there && 'it is not installed', timeout: 60_000 }, async () => {
  let offered: string[] | undefined;
  let asked = () => {};
  const first = new Promise<void>(done => asked = done);
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : {}, { id, method, params } = body;
    if (request.url === '/world') {
      const result = method === 'initialize' ? { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'world', version: '1' } }
        : method === 'tools/list' ? { tools: [{ name: 'look', description: 'Look.', inputSchema: { type: 'object', properties: {} } }] } : {};
      return id === undefined ? response.writeHead(202).end() : response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id, result }));
    }
    response.writeHead(400, { 'content-type': 'application/json' }).end('{"type":"error","error":{"type":"invalid_request_error","message":"No."}}');
    if (!request.url!.startsWith('/v1/messages') || !body.messages) return;
    offered = (body.tools ?? []).map((tool: { name: string }) => tool.name);
    asked();
  });
  await new Promise<void>(listening => server.listen(0, '127.0.0.1', listening));
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { CLAUDE_CONFIG_DIR: join(base, 'config'), ANTHROPIC_BASE_URL: address, ANTHROPIC_API_KEY: 'none', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' });
  const mind = claude(programs).wake({
    model: '', knows: 'You are Mia.', brief: 'Live!', tools: `${address}/world`, folder: mkdtempSync(join(base, 'w-')),
    thinks: () => {}, writes: () => {}, transcript: () => {}, failed: () => {}, stopped: () => asked(),
  });
  await first;
  mind.end();
  server.closeAllConnections();
  server.close();
  assert.deepEqual(offered?.filter(name => name !== PLACEHOLDER), ['mcp__world__look']);
});
