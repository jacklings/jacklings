// pi, for every provider the person set up in it, driven in RPC mode (JSON, a line each). It has its
// own PI_CODING_AGENT_DIR and its own tools off; pi tells the model its folder, so the folder's name says nothing.

import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lines, watch, type MindKind, type Provider, type Waking } from '../mind.ts';
import type { Programs } from '../programs.ts';
import { writeSecret } from '../secrets.ts';

const BARE = ['--mode', 'rpc', '--no-session', '--offline', '--no-extensions', '--no-skills', '--no-prompt-templates',
              '--no-themes', '--no-context-files'];

const blocks = (message: any, type: 'thinking' | 'text') =>
  (message.content ?? []).filter((block: any) => block.type === type).map((block: any) => block[type]?.trim()).filter(Boolean).join('\n\n');

const PROGRAM = 'pi';

export function pi({ folder: ais, start, run, version, terminal }: Programs): MindKind {
  const home = join(ais, 'pi');
  /** pi's keys and logins. */
  const kept = join(home, 'auth.json');
  const keys = (): Record<string, { type: string; key?: string }> => (existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : {});
  const keepKeys = (all: Record<string, unknown>): void => writeSecret(kept, JSON.stringify(all, null, 2));

  function rpc(args: string[], folder: string | undefined, heard: (record: any) => void, waking: Pick<Waking, 'failed' | 'broke'>) {
    mkdirSync(home, { recursive: true });
    const process: ChildProcess = start(PROGRAM, [...BARE, ...args], { cwd: folder, stdio: ['pipe', 'pipe', 'pipe'],
                                                                     env: { PI_CODING_AGENT_DIR: home } });
    const asked = new Map<string, (data: any) => void>();
    let next = 0;
    watch(process, waking);
    lines(process.stdout!, line => {
      let record;
      try { record = JSON.parse(line); } catch { return; }
      if (record.type === 'response') {
        if (!record.success) waking.failed(`${record.command}: ${record.error}\n`);
        asked.get(record.id)?.(record.success ? record.data : null);
        asked.delete(record.id);
      }
      heard(record);
    });
    const ask = (command: object) => new Promise<any>(answered => {
      const id = String(++next);
      asked.set(id, answered);
      process.stdin!.write(JSON.stringify({ id, ...command }) + '\n');
    });
    return { process, ask };
  }

  return {
    title: 'pi',
    about: 'API keys of many providers: Z.ai (GLM), DeepSeek, OpenRouter, Mistral and more.',
    site: 'https://pi.dev',
    noOwnTools: {
      how: 'Started with a list of tools that holds the stage\'s only (`--tools`), or with none (`--no-tools`).',
      shown: 'Nothing yet but its flags: we have not looked at the program as it runs.',
    },
    npmPackage: '@earendil-works/pi-coding-agent',
    terminal: () => terminal(PROGRAM),

    async setup() {
      const installed = await version(PROGRAM);
      if (!installed) return { there: false };
      const has = Object.keys(keys());
      return { there: true, version: installed, account: has.length ? `Keys for ${has.join(', ')}` : undefined };
    },

    keys: {
      /** pi lists its providers nowhere but in what it says of one it does not know. */
      async providers() {
        const { out } = await run(PROGRAM, ['auth', 'login', 'unknown-provider'], { env: { PI_CODING_AGENT_DIR: home } });
        return /Providers: (.*)/.exec(out)?.[1]?.split(',').map(name => name.trim()).filter(Boolean) ?? [];
      },
      kept: async () => Object.entries(keys()).filter(([, one]) => one.type === 'api_key').map(([provider]) => provider),
      async keep(provider, key) {
        keepKeys({ ...keys(), [provider]: { type: 'api_key', key: key.trim() } });
      },
      async forget(provider) {
        const { [provider]: _, ...rest } = keys();
        keepKeys(rest);
      },
    },

    providers() {
      return new Promise((resolve, reject) => {
        const server = rpc(['--no-tools', '--no-mcp'], undefined, () => {}, { failed: () => {} });
        const done = (error: Error | null, providers?: Provider[]) => {
          clearTimeout(late);
          server.process.kill();
          if (error) reject(error);
          else resolve(providers!);
        };
        const late = setTimeout(() => done(new Error('did not answer')), 30_000);
        server.process.on('error', error => done(error));
        type Listed = { models?: { id: string; name?: string; provider: string; contextWindow?: number; reasoning?: boolean }[] };
        void Promise.all([server.ask({ type: 'get_available_models' }), server.ask({ type: 'get_state' })]).then(([listed, state]: [Listed | null, any]) => {
          const providers = new Map<string, Provider>();
          for (const model of listed?.models ?? []) {
            const provider = providers.get(model.provider) ?? { id: model.provider, title: model.provider, models: [] };
            providers.set(model.provider, provider);
            provider.models.push({
              id: `${model.provider}/${model.id}`, title: model.name ?? model.id,
              about: [model.reasoning ? 'thinks' : '', model.contextWindow ? `${Math.round(model.contextWindow / 1000)}k context` : ''].filter(Boolean).join(' · '),
              usual: state?.model?.provider === model.provider && state?.model?.id === model.id,
            });
          }
          if (!providers.size) return done(new Error('no key'));
          done(null, [...providers.values()]);
        });
      });
    },

    wake(waking) {
      // `exposure: 'direct'` hands the tools to the model as they are, not through pi's tool search or code mode.
      const folder = mkdtempSync(join(waking.folder, 'a-'));
      mkdirSync(join(folder, '.pi'));
      const servers = waking.tools ? { world: { url: waking.tools, exposure: 'direct' } } : {};
      writeFileSync(join(folder, '.pi', 'mcp.json'), JSON.stringify({ mcpServers: servers, autoEnableCodemode: false }));
      // Who pays: the model's provider ("zai/glm-5") has a key or a subscription.
      const login = waking.model ? keys()[waking.model.split('/')[0]!]?.type : undefined;
      const paid = login === 'api_key' ? 'api' as const : login ? 'subscription' as const : undefined;
      /** In tokens, as of the last answer. */
      let size = 0;
      /** Of its last answer: it tries again by itself before it settles. */
      let error: string | undefined;
      const server = rpc([
        '--approve', '--system-prompt', waking.knows,
        ...(waking.model ? ['--model', waking.model] : []),
        // MCP is an extension of pi's, off with all the others: that one is put back.
        ...(waking.tools ? ['--extension', 'builtin:mcp', '--tools', 'mcp__world__*'] : ['--no-tools', '--no-mcp']),
      ], folder, record => {
        waking.transcript(JSON.stringify(record));
        if (record.type === 'message_end' && record.message?.role === 'assistant') {
          const thought = blocks(record.message, 'thinking'), written = blocks(record.message, 'text');
          if (thought) waking.thinks(thought);
          if (written) waking.writes(written);
          error = record.message.errorMessage;
          if (error) waking.failed(`${error}\n`);
          const usage = record.message.usage;
          if (usage) size = (usage.input ?? 0) + (usage.cacheWrite ?? 0) + (usage.cacheRead ?? 0) + (usage.output ?? 0);
          if (usage) waking.used?.({ input: (usage.input ?? 0) + (usage.cacheWrite ?? 0), cached: usage.cacheRead ?? 0, output: usage.output ?? 0,
                                     cost: typeof usage.cost?.total === 'number' ? usage.cost.total : undefined, paid });
        } else if (record.type === 'response' && record.command === 'prompt' && !record.success) {
          waking.broke?.(String(record.error));
        } else if (record.type === 'agent_settled') {
          if (error) waking.broke?.(error);
          // pi cannot be told a size, but sums up when asked to: between turns is the only safe time.
          if (!waking.compactAt || size < waking.compactAt) return waking.stopped();
          const before = size;
          size = 0;
          void server.ask({ type: 'compact' }).then(done => {
            if (done) waking.compacted?.(before);
            waking.stopped();
          });
        }
      }, waking);
      const tell = (text: string) => void server.ask({ type: 'prompt', message: text });
      tell(waking.brief);
      return {
        tell,
        end() {
          server.process.kill();
          rmSync(folder, { recursive: true, force: true });
        },
      };
    },
  };
}
