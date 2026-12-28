// The doors: a small MCP server (JSON-RPC over HTTP) on 127.0.0.1 that serves every jackling of every scene its
// tools, and every AI that reads a finished scene for a lens the record's tools, each at an address of its own.

import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { schema, type Tool } from '@jacklings/host';
import type { Scene } from './scene.ts';

/** Tools served to whoever is at an address: `who` is the jackling, or 0. */
export interface Served {
  tools(who: number): Record<string, Tool>;
  act(who: number, tool: string, args: unknown): Promise<string>;
}

interface Message { jsonrpc?: string; id?: number | string; method?: string; params?: Record<string, any> }

export class Doors {
  private readonly served = new Map<string, Served>();
  private server: Server | null = null;
  private port = 0;

  open(): Promise<void> {
    this.server = createServer((request, response) => void this.serve(request, response));
    return new Promise(resolve => this.server!.listen(0, '127.0.0.1', () => {
      this.port = (this.server!.address() as AddressInfo).port;
      resolve();
    }));
  }

  close(): void {
    this.server?.close();
    this.server?.closeAllConnections();
  }

  let(scene: Scene): (who: number) => string {
    const { at, close } = this.lend(scene);
    scene.listeners.push({ ended: () => void setTimeout(close, 5000).unref() });
    return at;
  }

  /** Serves these tools until closed, at an address for each who. */
  lend(served: Served): { at(who: number): string; close(): void } {
    // Not to be guessed: no other process of this computer acts for a jackling, or reads a scene.
    const key = randomBytes(12).toString('hex');
    this.served.set(key, served);
    return { at: who => `http://127.0.0.1:${this.port}/mcp/${key}/${who}`, close: () => void this.served.delete(key) };
  }

  private async serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const [, , key, who] = (request.url ?? '').split('/');
    const served = this.served.get(key ?? '');
    if (!served) return void response.writeHead(404).end();
    if (request.method !== 'POST') return void response.writeHead(405, { Allow: 'POST' }).end();
    let body = '';
    try {
      for await (const chunk of request) body += chunk;
    } catch {
      // Its asker is gone, as a mind is that ended while it asked: nobody is answered.
      return;
    }
    let asked: Message | Message[];
    try {
      asked = JSON.parse(body);
    } catch {
      return void response.writeHead(400).end();
    }
    const answers = [];
    for (const message of Array.isArray(asked) ? asked : [asked]) {
      if (message.id === undefined) continue;
      answers.push({ jsonrpc: '2.0', id: message.id, ...await this.answer(served, Number(who), message) });
    }
    if (!answers.length) return void response.writeHead(202).end();
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(Array.isArray(asked) ? answers : answers[0]));
  }

  private async answer(served: Served, who: number, { method, params = {} }: Message): Promise<object> {
    if (method === 'initialize')
      return { result: { protocolVersion: params.protocolVersion ?? '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'world', version: '1' } } };
    if (method === 'ping') return { result: {} };
    if (method === 'tools/list')
      return { result: { tools: Object.entries(served.tools(who)).map(([name, tool]) => ({ name, description: tool.about, inputSchema: schema(tool.args) })) } };
    if (method === 'tools/call')
      return { result: { content: [{ type: 'text', text: await served.act(who, String(params.name), params.arguments) }] } };
    return { error: { code: -32601, message: 'Method not found' } };
  }
}
