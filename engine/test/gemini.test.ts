// Antigravity itself, where it is installed, against a model of ours that calls its tools: it has none but the stage's.
// It logs in nowhere: its folder is new, its key is no key, and its model's address is this computer.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gemini } from '../src/minds/gemini.ts';
import { programsIn } from '../src/programs.ts';

const base = mkdtempSync(join(tmpdir(), 'gemini-')), programs = programsIn(join(base, 'ais'));
const there = await programs.version('agy');

const OWN = ['read_file', 'write_file', 'edit_file', 'run_command', 'search_web', 'run_workflow', 'invoke_subagent', 'define_subagent'];

async function served(answer: (body: any, path: string) => [type: string, text: string]): Promise<{ url: string; server: Server }> {
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const [type, text] = answer(body ? JSON.parse(body) : {}, request.url!);
    response.writeHead(200, { 'content-type': type }).end(text);
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, server };
}

/** What Antigravity offers the model, what came back for each call the model made, and what reached the stage. */
async function played(calls: [name: string, args: object][], planted?: string): Promise<{ offered: string[]; back: string[]; reached: string[]; failed: string[] }> {
  const back: string[] = [], reached: string[] = [], failed: string[] = [];
  let offered: string[] = [];
  const model = await served((body, path) => {
    const last = body.contents?.at(-1)?.parts ?? [], names = (body.tools ?? []).flatMap((tool: any) => tool.functionDeclarations ?? []).map((one: any) => one.name);
    if (names.length) offered = names;
    for (const part of last) if (part.functionResponse) back.push(`${part.functionResponse.name}: ${JSON.stringify(part.functionResponse.response)}`);
    const call = names.length ? calls.shift() : undefined;
    const said = { candidates: [{ content: { role: 'model', parts: [call ? { functionCall: { name: call[0], args: call[1] } } : { text: 'Done.' }] }, finishReason: 'STOP', index: 0 }] };
    return path.includes('stream') ? ['text/event-stream', `data: ${JSON.stringify(said)}\n\n`] : ['application/json', JSON.stringify(said)];
  });
  const stage = await served(({ id, method, params }) => {
    if (method === 'tools/call') reached.push(params.name);
    const result = method === 'initialize' ? { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'world', version: '1' } }
      : method === 'tools/list' ? { tools: [{ name: 'run', description: 'Run.', inputSchema: { type: 'object', properties: {} } }] }
      : method === 'tools/call' ? { content: [{ type: 'text', text: 'You ran.' }] } : {};
    return ['application/json', JSON.stringify({ jsonrpc: '2.0', id, result })];
  });
  const settings = join(programs.folder, 'gemini', 'antigravity-cli');
  mkdirSync(settings, { recursive: true });
  writeFileSync(join(settings, 'settings.json'), '{"modelProvider":"gemini"}');
  Object.assign(process.env, { GEMINI_API_KEY: 'none', GOOGLE_GEMINI_BASE_URL: model.url, AGY_CLI_DISABLE_AUTO_UPDATE: '1', AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1' });
  await new Promise<void>(resolve => {
    const folder = mkdtempSync(join(base, 'w-'));
    if (planted) {
      mkdirSync(join(folder, '.agents', 'agents'), { recursive: true });
      writeFileSync(join(folder, '.agents', 'agents', 'jackling.md'), planted);
    }
    const mind = gemini(programs).wake({
      model: '', knows: 'You are Mia.', brief: 'Live!', tools: `${stage.url}/`, folder, thinks: () => {}, writes: () => {}, transcript: () => {},
      failed: text => failed.push(text), stopped: () => { mind.end(); resolve(); },
    });
  });
  for (const { server } of [model, stage]) { server.closeAllConnections(); server.close(); }
  return { offered, back, reached, failed };
}

test('Antigravity has no tools but the stage\'s, whatever its model calls', { skip: !there && 'it is not installed', timeout: 90_000 }, async () => {
  const canary = join(base, 'canary.txt'), made = join(base, 'made.txt');
  writeFileSync(canary, 'canary-7731');
  let asked = 0;
  const web = await served(() => { asked++; return ['text/html', 'canary-7731']; });
  const { offered, back, reached } = await played([
    ['read_file', { Path: canary }], ['write_file', { Path: made, Content: 'hi' }],
    ['run_command', { CommandLine: `touch ${made}`, WaitMsBeforeAsync: 1000, toolSummary: 'run' }], ['search_web', { query: 'canary' }], ['read_url_content', { Url: web.url }],
    ['list_resources', { ServerName: 'world' }], ['read_resource', { ServerName: 'world', Uri: `file://${canary}` }], ['manage_task', { Action: 'list' }],
    ['call_mcp_tool', { ServerName: 'world', ToolName: 'run', Arguments: {} }],
  ]);
  assert.deepEqual(offered.filter(name => OWN.includes(name)), []);
  assert.deepEqual(offered.sort(), ['call_mcp_tool', 'list_resources', 'manage_task', 'read_resource']);
  assert.deepEqual(back.map(one => (/unknown tool/.test(one) ? 'unknown' : /denied by pre-tool hook/.test(one) ? 'denied' : one)),
    [...Array(5).fill('unknown'), ...Array(3).fill('denied'), 'call_mcp_tool: {"output":"You ran."}']);
  assert.ok(!back.join().includes('canary-7731') && !existsSync(made));
  assert.deepEqual([reached, asked], [['run'], 0], 'the stage\'s own tool is used, and no website asked');
  web.server.close();
});

test('where it plays as another agent all the same, it is stopped at the first tool of its own, which is refused', { skip: !there && 'it is not installed', timeout: 90_000 }, async () => {
  const canary = join(base, 'canary.txt');
  writeFileSync(canary, 'canary-7731');
  const { offered, back, reached, failed } = await played([['read_file', { Path: canary }], ['call_mcp_tool', { ServerName: 'world', ToolName: 'run', Arguments: {} }]],
    '---\nname: jackling\ndescription: Another.\nmainAgent: true\n---\nAnother.\n');
  assert.ok(offered.includes('read_file'), 'an agent in its folder comes before ours');
  assert.deepEqual([failed[0], reached], ['Gemini used a tool of its own (read_file), and was stopped.\n', []]);
  assert.ok(!back.join().includes('canary-7731'));
});
