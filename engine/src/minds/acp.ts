// Any agent that speaks ACP, the Agent Client Protocol (agentclientprotocol.com): Antigravity
// (Gemini), Grok Build and others. One session per jackling; only the stage's tools are allowed, each by its exact name.

import type { ChildProcess } from 'node:child_process';
import { lines, watch, type MindKind, type AiModel, type Provider, type Setup, type Waking } from '../mind.ts';
import { neutralFolder, type Programs } from '../programs.ts';
import { toolsAt } from './local.ts';

export interface Speaker {
  title: string;
  about: string;
  site: string;
  noOwnTools: MindKind['noOwnTools'];
  program: string;
  args: string[];
  account: string;
  paid: 'api' | 'subscription';
  maker(model: string): { id: string; title: string };
  install?(): Promise<void>;
  /** Switches off the agent's own tools and settings. ACP has no system prompt: `meta` goes as `_meta` with session/new. */
  bare(waking: Pick<Waking, 'knows' | 'folder'>): { args?: string[]; env?: Record<string, string>; meta?: object };
  /** The tool of ours a call is for, from the fields the agent fills in itself, never from a text it shows; null: any other. */
  calls(call: any): { server: string; tool: string } | null;
  /** The agent's tools that stay when its own are off: what calls ours, after asking, and what does nothing. Should any
   *  other run, it is stopped. */
  stays: readonly string[];
  /** The id of the login in the browser, of the methods it offers. */
  signIn?(methods: { id: string; name: string }[]): string | undefined;
}

type Hearing = Pick<Waking, 'failed' | 'broke'>;
type Method = { id: string; name: string };
type Session = { sessionId: string; models?: { availableModels?: { modelId: string; name?: string; description?: string | null }[]; currentModelId?: string };
                 configOptions?: { id: string; category?: string; currentValue?: string; options?: { value: string; name?: string; description?: string | null }[] }[] };
type Asking = (method: string, params: object) => Promise<any>;

const modelSetting = (session: Session) => session.configOptions?.find(option => option.category === 'model' || option.id === 'model');

function offered(session: Session): AiModel[] {
  const { availableModels = [], currentModelId } = session.models ?? {};
  if (availableModels.length)
    return availableModels.map(model => ({ id: model.modelId, title: model.name ?? model.modelId, about: model.description ?? '', usual: model.modelId === currentModelId }));
  const setting = modelSetting(session);
  return (setting?.options ?? []).map(option => ({ id: option.value, title: option.name ?? option.value, about: option.description ?? '', usual: option.value === setting!.currentValue }));
}

function choose(ask: Asking, session: Session, model: string): Promise<unknown> {
  const setting = modelSetting(session);
  return session.models?.availableModels?.length || !setting ? ask('session/set_model', { sessionId: session.sessionId, modelId: model })
    : ask('session/set_config_option', { sessionId: session.sessionId, configId: setting.id, value: model });
}

/** What the stage's tools are called by, as a server of the agent's. */
const WORLD = 'world';

export function acp(speaker: Speaker, { start, version, terminal }: Pick<Programs, 'start' | 'version' | 'terminal'>): MindKind {
  function agentIn(folder: string, extra: { args?: string[]; env?: Record<string, string> },
                   heard: (message: any) => void, waking: Hearing, permit: (call: any) => boolean = () => false) {
    const process: ChildProcess = start(speaker.program, [...speaker.args, ...extra.args ?? []],
                                        { cwd: folder, stdio: ['pipe', 'pipe', 'pipe'], env: extra.env });
    const asked = new Map<number, { answered: (result: any) => void; refused: (error: Error) => void }>();
    let next = 0;
    const write = (message: object) => process.stdin!.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
    watch(process, waking);
    process.on('close', () => { for (const { refused } of asked.values()) refused(new Error(`${speaker.title} ended.`)); });
    lines(process.stdout!, line => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      heard(message);
      if (message.id !== undefined && message.method === 'session/request_permission') {
        const { options = [], toolCall } = message.params ?? {};
        const kind = permit(toolCall) ? 'allow' : 'reject';
        const option = options.find((found: any) => found.kind === `${kind}_once`) ?? options.find((found: any) => String(found.kind).startsWith(kind));
        write({ id: message.id, result: { outcome: option ? { outcome: 'selected', optionId: option.optionId } : { outcome: 'cancelled' } } });
      } else if (message.id !== undefined && message.method) {
        write({ id: message.id, error: { code: -32601, message: 'Not offered.' } });
      } else if (message.id !== undefined) {
        const waiting = asked.get(message.id);
        asked.delete(message.id);
        if (message.error) waiting?.refused(Object.assign(new Error(message.error.message ?? 'It refused.'), { code: message.error.code }));
        else waiting?.answered(message.result);
      }
    });
    const ask: Asking = (method, params) => new Promise((answered, refused) => {
      asked.set(++next, { answered, refused });
      write({ id: next, method, params });
    });
    const begun = ask('initialize', {
      protocolVersion: 1, clientInfo: { name: 'jacklings', title: 'Jacklings', version: '1' },
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    });
    return { process, begun, ask: ((method, params) => begun.then(() => ask(method, params))) as Asking };
  }

  const bareAgent = () => {
    const folder = neutralFolder();
    return { folder, agent: agentIn(folder, speaker.bare({ knows: '', folder }), () => {}, { failed: () => {} }) };
  };

  const session = () => new Promise<{ methods: Method[]; session: Session }>((resolve, reject) => {
    const { folder, agent } = bareAgent();
    const done = (error: Error | null, found?: { methods: Method[]; session: Session }) => {
      clearTimeout(late);
      agent.process.kill();
      if (error) reject(error);
      else resolve(found!);
    };
    const late = setTimeout(() => done(new Error(`${speaker.title} did not answer.`)), 30_000);
    agent.process.on('error', error => done(error));
    agent.begun.then(async init => {
      done(null, { methods: init?.authMethods ?? [], session: await agent.ask('session/new', { cwd: folder, mcpServers: [] }) });
    }).catch(error => done(error));
  });

  return {
    title: speaker.title,
    about: speaker.about,
    site: speaker.site,
    noOwnTools: speaker.noOwnTools,
    install: speaker.install,
    terminal: () => terminal(speaker.program),

    async setup(): Promise<Setup> {
      const installed = await version(speaker.program);
      if (!installed) return { there: false };
      // Logged in is who can open a session.
      const open = await session().then(() => true, () => false);
      return { there: true, version: installed, account: open ? `Logged in with ${speaker.account}` : undefined };
    },

    login: speaker.signIn && (async () => {
      const { agent } = bareAgent();
      const init = await agent.begun;
      const method = speaker.signIn!(init?.authMethods ?? []);
      const done = method ? agent.ask('authenticate', { methodId: method }).then(() => true, () => false) : Promise.resolve(false);
      const late = setTimeout(() => agent.process.kill(), 15 * 60_000);
      void done.then(() => { clearTimeout(late); agent.process.kill(); });
      return { url: null, done };
    }),

    async providers(): Promise<Provider[]> {
      const providers = new Map<string, Provider>();
      const opened = await session().catch(() => { throw new Error('not logged in'); });
      for (const model of offered(opened.session)) {
        const { id, title } = speaker.maker(model.id);
        if (!providers.has(id)) providers.set(id, { id, title, models: [] });
        providers.get(id)!.models.push(model);
      }
      return [...providers.values()];
    },

    wake(waking) {
      const waiting: string[] = [waking.brief];
      let sessionId: string | null = null, busy = true, ended = false;
      let pending: { kind: 'thought' | 'text'; text: string } | null = null;
      const flush = () => {
        const text = pending?.text.trim();
        if (text) (pending!.kind === 'thought' ? waking.thinks : waking.writes)(text);
        pending = null;
      };
      let names: string[] = [];
      // Tokens come with each prompt's answer; a cost, if said, is a running total of the session.
      let cost: number | undefined, costBefore = 0;
      const broke = (why: string) => ended || waking.broke?.(why);
      const bare = speaker.bare(waking);
      const agent = agentIn(waking.folder, bare, message => {
        if (message.method !== 'session/update') return;
        waking.transcript(JSON.stringify(message));
        const update = message.params?.update ?? {};
        const kind = update.sessionUpdate === 'agent_thought_chunk' ? 'thought' : update.sessionUpdate === 'agent_message_chunk' ? 'text' : null;
        if (kind && update.content?.type === 'text') {
          if (pending?.kind !== kind) flush();
          pending ??= { kind, text: '' };
          pending.text += update.content.text;
        } else if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
          if (update.sessionUpdate === 'tool_call') flush();
          if (update.status !== 'failed' && (update.sessionUpdate === 'tool_call' || update.name !== undefined) && !speaker.stays.includes(update.name)) {
            const why = `${speaker.title} used a tool of its own (${update.name ?? update.title}), and was stopped.`;
            waking.failed(`${why}\n`);
            waking.broke?.(why);
            agent.process.kill();
          }
        } else if (update.sessionUpdate === 'usage_update' && typeof update.cost?.amount === 'number' && update.cost.currency === 'USD') {
          cost = update.cost.amount;
        }
      }, { failed: text => ended || waking.failed(text), broke }, call => {
        const called = speaker.calls(call);
        return called?.server === WORLD && names.includes(called.tool);
      });

      const turn = (text: string) => {
        busy = true;
        agent.ask('session/prompt', { sessionId, prompt: [{ type: 'text', text }] }).then(answer => {
          flush();
          const usage = answer?.usage;
          if (usage) {
            waking.used?.({ input: (usage.inputTokens ?? 0) + (usage.cachedWriteTokens ?? 0), cached: usage.cachedReadTokens ?? 0,
                            output: usage.outputTokens ?? 0, cost: cost === undefined ? undefined : Math.max(0, cost - costBefore), paid: speaker.paid });
            costBefore = cost ?? 0;
          }
          if (answer?.stopReason && !['end_turn', 'cancelled'].includes(answer.stopReason)) waking.failed(`It stopped: ${answer.stopReason}\n`);
        }, (error: Error) => {
          flush();
          if (!ended) waking.failed(`${error.message}\n`);
          broke(error.message);
        }).finally(() => {
          busy = false;
          if (ended) return;
          if (waiting.length) return turn(waiting.shift()!);
          waking.stopped();
        });
      };

      (async () => {
        names = waking.tools ? (await toolsAt(waking.tools)).map(tool => tool.name) : [];
        const opening = {
          cwd: waking.folder, mcpServers: waking.tools ? [{ type: 'http', name: WORLD, url: waking.tools, headers: [] }] : [],
          ...bare.meta && { _meta: bare.meta } };
        const opened: Session = await agent.ask('session/new', opening);
        if (waking.model) await choose(agent.ask, opened, waking.model);
        sessionId = opened.sessionId;
        turn(waiting.shift()!);
      })().catch((error: Error) => {
        waking.failed(`${error.message}\n`);
        broke(error.message);
        waking.stopped();
      });

      return {
        tell(text) {
          waiting.push(text);
          if (sessionId && !busy) turn(waiting.shift()!);
        },
        end() {
          ended = true;
          if (sessionId) agent.process.stdin!.write(JSON.stringify({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId } }) + '\n');
          agent.process.kill();
        },
      };
    },
  };
}
