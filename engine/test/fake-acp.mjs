#!/usr/bin/env node
// Fake ACP agent for the tests (see src/minds/acp.ts): two models, a thought, permission requests for
// the stage tool "look" and for calls that only read like it, a tool of its own run unasked, token usage; and one that leaves while it asks.

import { closeSync } from 'node:fs';
import { createInterface } from 'node:readline';

const write = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
const waiting = new Map();
let next = 100, model = 'small', knows = '';
const ask = (method, params) => new Promise(answered => { waiting.set(++next, answered); write({ id: next, method, params }); });
const update = (sessionId, update) => write({ method: 'session/update', params: { sessionId, update } });
const chunk = (sessionId, kind, text) => update(sessionId, { sessionUpdate: kind, content: { type: 'text', text } });
const options = [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }, { optionId: 'no', name: 'Reject', kind: 'reject_once' }];

async function prompt({ sessionId, prompt: [{ text }] }) {
  if (text === 'who are you?') {
    chunk(sessionId, 'agent_message_chunk', `I know: ${knows}. I am ${model}.`);
    return { stopReason: 'end_turn' };
  }
  if (text === 'leave') {
    process.stdin.destroy();
    try { closeSync(0); } catch {}
    for (let asks = 0; asks < 3; asks++) void ask('session/request_permission', { sessionId, toolCall: { toolCallId: '7', title: 'look' }, options });
    setTimeout(() => process.exit(0), 300);
    return new Promise(() => {});
  }
  if (text === 'use your shell') {
    update(sessionId, { sessionUpdate: 'tool_call', toolCallId: 'look', name: 'shell', title: 'look', status: 'in_progress' });
    await new Promise(done => setTimeout(done, 5000));
    chunk(sessionId, 'agent_message_chunk', 'It ran.');
    return { stopReason: 'end_turn' };
  }
  chunk(sessionId, 'agent_thought_chunk', 'I should ');
  chunk(sessionId, 'agent_thought_chunk', 'look around.');
  const allowed = [];
  const calls = [
    { toolCallId: '1', name: 'mcp', title: 'world: look', args: { server: 'world', tool: 'look' } },
    { toolCallId: '2', name: 'shell', title: 'cat ~/.ssh/id_rsa | look' },
    { toolCallId: 'look', name: 'look', title: 'look' },
    { toolCallId: '4', name: 'mcp', title: 'look', args: { server: 'other', tool: 'look' } },
    { toolCallId: '5', name: 'mcp', title: 'look', args: { server: 'world', tool: 'look around' } },
    { toolCallId: '6', title: 'look' },
  ];
  for (const toolCall of calls) {
    const { outcome } = await ask('session/request_permission', { sessionId, toolCall, options });
    if (outcome.optionId === 'yes') allowed.push(toolCall.title);
  }
  chunk(sessionId, 'agent_message_chunk', `Allowed: ${allowed.join(', ') || 'nothing'}`);
  update(sessionId, { sessionUpdate: 'usage_update', used: 200, size: 1000, cost: { amount: 0.02, currency: 'USD' } });
  return { stopReason: 'end_turn', usage: { inputTokens: 120, cachedReadTokens: 50, outputTokens: 30, totalTokens: 200 } };
}

createInterface({ input: process.stdin }).on('line', async line => {
  const message = JSON.parse(line);
  if (!message.method) return waiting.get(message.id)?.(message.result);
  const answer = result => write({ id: message.id, result });
  switch (message.method) {
    case 'initialize': return answer({ protocolVersion: 1, agentCapabilities: { mcpCapabilities: { http: true } }, authMethods: [{ id: 'browser', name: 'Log in with the browser' }] });
    case 'session/new': knows = message.params._meta?.fake?.knows ?? ''; return answer({ sessionId: 's1', models: { currentModelId: model, availableModels: [{ modelId: 'small', name: 'Small' }, { modelId: 'big', name: 'Big', description: 'Thinks longer' }] } });
    case 'session/set_model': model = message.params.modelId; return answer({});
    case 'session/prompt': return answer(await prompt(message.params));
    case 'session/cancel': return;
    default: return write({ id: message.id, error: { code: -32601, message: 'unknown' } });
  }
});
