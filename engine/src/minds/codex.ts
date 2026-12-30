// Codex, with the person's own login, driven through `codex app-server` (JSON-RPC, a line each).
// It has its own CODEX_HOME and its own tools switched off, so it has the stage's only.

import type { ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { lines, watch, type MindKind, type Waking } from '../mind.ts';
import type { Programs } from '../programs.ts';

const SWITCHED_OFF = [
  'features.shell_tool=false', 'features.view_image=false', 'features.multi_agent=false', 'features.goals=false',
  'web_search="disabled"', 'tools.experimental_request_user_input={enabled=false}',
  'include_environment_context=false', 'include_permissions_instructions=false', 'include_apps_instructions=false',
  'include_collaboration_mode_instructions=false', 'skills.include_instructions=false',
  'check_for_update_on_startup=false', 'model_reasoning_summary="detailed"',
];

type Account = { type: string; email?: string | null; planType?: string | null } | null;
type Listed = { data?: { id: string; displayName: string; description: string; hidden: boolean; isDefault: boolean }[] };

const plan = (account: NonNullable<Account>) => (account.type === 'chatgpt' ? `ChatGPT${account.planType ? ` ${account.planType[0]!.toUpperCase()}${account.planType.slice(1)}` : ''}` : 'OpenAI key');

const PROGRAM = 'codex';

export function codex({ folder: ais, start, version, terminal }: Programs): MindKind {
  const home = join(ais, 'codex');

  function appServer(folder: string | undefined, heard: (message: any) => void, waking: Pick<Waking, 'failed' | 'broke'>) {
    const { failed } = waking;
    mkdirSync(home, { recursive: true });
    const process: ChildProcess = start(PROGRAM, ['app-server', ...SWITCHED_OFF.flatMap(setting => ['-c', setting])],
                                        { cwd: folder, stdio: ['pipe', 'pipe', 'pipe'], env: { CODEX_HOME: home } });
    const asked = new Map<number, (answer: any, error?: { message?: string }) => void>();
    let next = 0;
    const write = (message: object) => process.stdin!.write(JSON.stringify(message) + '\n');
    watch(process, waking);
    lines(process.stdout!, line => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.id !== undefined && message.method) {
        // What the server asks of us (an approval, say) is always refused.
        write({ id: message.id, error: { code: -32601, message: 'Nobody is here to answer.' } });
      } else if (message.id !== undefined) {
        if (message.error) failed(`${JSON.stringify(message.error)}\n`);
        asked.get(message.id)?.(message.result, message.error);
        asked.delete(message.id);
      }
      heard(message);
    });
    /** `refused`: told why, where the server answers with an error. */
    const ask = (method: string, params: object, refused?: (why: string) => void) => new Promise<any>(answered => {
      asked.set(++next, (answer, error) => {
        if (error) refused?.(error.message ?? JSON.stringify(error));
        answered(answer);
      });
      write({ id: next, method, params });
    });
    const begun = ask('initialize', { clientInfo: { name: 'jacklings', title: 'Jacklings', version: '1' } }).then(() => write({ method: 'initialized' }));
    return { process, ask: (method: string, params: object, refused?: (why: string) => void) => begun.then(() => ask(method, params, refused)) };
  }

  function asking<T>(questions: [method: string, params: object][]): Promise<T> {
    return new Promise((resolve, reject) => {
      const server = appServer(undefined, () => {}, { failed: () => {} });
      const done = (error: Error | null, answers?: unknown) => {
        clearTimeout(late);
        server.process.kill();
        if (error) reject(error);
        else resolve(answers as T);
      };
      const late = setTimeout(() => done(new Error('did not answer')), 30_000);
      server.process.on('error', error => done(error));
      void Promise.all(questions.map(([method, params]) => server.ask(method, params))).then(answers => done(null, answers));
    });
  }

  return {
    title: 'Codex',
    about: 'Your ChatGPT account.',
    site: 'https://developers.openai.com/codex',
    noOwnTools: {
      how: 'Shell, images, web and agents are switched off by its settings; what it asks is refused, and its sandbox can read files but not write them.',
      shown: 'Nothing yet but its settings: we have not looked at the program as it runs.',
    },
    npmPackage: '@openai/codex',
    terminal: () => terminal(PROGRAM),
    app: { title: 'Codex', url: 'codex://new', folder: 'path' },

    async setup() {
      const installed = await version(PROGRAM);
      if (!installed) return { there: false };
      const [{ account }] = await asking<[{ account: Account }]>([['account/read', {}]]);
      return { there: true, version: installed, account: account ? [account.email, plan(account)].filter(Boolean).join(' · ') : undefined };
    },

    /** The server waits for the browser to come back, and ends once the login is done. */
    async login() {
      let finished: (worked: boolean) => void = () => {};
      const done = new Promise<boolean>(resolve => finished = resolve);
      const server = appServer(undefined, message => {
        if (message.method === 'account/login/completed') finished(!!message.params?.success);
      }, { failed: () => {} });
      server.process.on('close', () => finished(false));
      const late = setTimeout(() => finished(false), 15 * 60_000);
      void done.then(() => {
        clearTimeout(late);
        server.process.kill();
      });
      const started = await server.ask('account/login/start', { type: 'chatgpt' });
      if (!started?.authUrl) finished(false);
      return { url: started?.authUrl ?? null, done };
    },

    async logout() {
      await asking([['account/logout', {}]]);
    },

    async providers() {
      const [{ account }, listed] = await asking<[{ account: Account }, Listed]>([['account/read', {}], ['model/list', {}]]);
      if (!account) throw new Error('not logged in');
      const models = (listed?.data ?? []).filter(model => !model.hidden).map(model => ({
        id: model.id, title: model.displayName, about: model.description, usual: model.isDefault }));
      return [{ id: 'openai', title: account.type === 'chatgpt' ? 'ChatGPT' : 'OpenAI', models }];
    },

    wake(waking) {
      let thread: string | null = null;
      const waiting: string[] = [];
      // Usage comes as a running total of the thread; who pays, the account says.
      let paid: 'api' | 'subscription' | undefined, before = { input: 0, cached: 0, output: 0 };
      const server = appServer(waking.folder, message => {
        if (message.method) waking.transcript(JSON.stringify(message));
        if (message.method === 'item/completed') {
          const item = message.params.item;
          if (item.type === 'agentMessage' && item.text?.trim()) waking.writes(item.text.trim());
          if (item.type === 'contextCompaction') waking.compacted?.();
          if (item.type === 'reasoning') {
            const text = [...item.summary, ...(item.summary.length ? [] : item.content)].join('\n\n').trim();
            if (text) waking.thinks(text);
          }
        } else if (message.method === 'turn/completed') {
          const { turn } = message.params;
          if (turn.status === 'failed') {
            const why = turn.error?.message ?? 'The turn failed.';
            waking.failed(`${why}\n`);
            waking.broke?.(why);
          }
          waking.stopped();
        } else if (message.method === 'thread/tokenUsage/updated') {
          const total = message.params?.tokenUsage?.total;
          if (!total) return;
          // inputTokens holds the cached ones too.
          const now = { input: (total.inputTokens ?? 0) - (total.cachedInputTokens ?? 0), cached: total.cachedInputTokens ?? 0, output: total.outputTokens ?? 0 };
          waking.used?.({ input: now.input - before.input, cached: now.cached - before.cached, output: now.output - before.output, paid });
          before = now;
        } else if (message.method === 'error') {
          waking.failed(`${JSON.stringify(message.params)}\n`);
        }
      }, waking);
      void server.ask('account/read', {}).then((answer: { account: Account } | null) => {
        if (answer?.account) paid = answer.account.type === 'chatgpt' ? 'subscription' : 'api';
      });
      const turn = (text: string) => server.ask('turn/start', { threadId: thread, input: [{ type: 'text', text, text_elements: [] }] }, waking.broke);
      void server.ask('thread/start', {
        model: waking.model || undefined, baseInstructions: waking.knows, cwd: waking.folder, ephemeral: true, approvalPolicy: 'never',
        // Should one of its own tools slip through, it could not write.
        sandbox: 'read-only',
        config: { mcp_servers: waking.tools ? { world: { url: waking.tools, default_tools_approval_mode: 'approve' } } : {},
                  ...waking.compactAt && { model_auto_compact_token_limit: waking.compactAt } },
      }, waking.broke).then(answer => {
        thread = answer?.thread?.id ?? null;
        if (!thread) return;
        for (const text of waiting.splice(0)) void turn(text);
      });
      const tell = (text: string) => {
        if (thread) void turn(text);
        else waiting.push(text);
      };
      tell(waking.brief);
      return { tell, end: () => server.process.kill() };
    },
  };
}
