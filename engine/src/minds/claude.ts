// Claude Code, with the person's own login. It gets the stage's tools and nothing else: none of
// its own tools, no settings, skills or memory of the person's, and it keeps no session.

import { lines, watch, type MindKind, type Provider, type Spent } from '../mind.ts';
import type { Programs } from '../programs.ts';

type Tokens = Pick<Spent, 'input' | 'cached' | 'output'>;

// With dontAsk, all that is not allowed (everything but the stage's tools) is refused at once instead of asked for.
const BARE = ['--tools', '', '--setting-sources', '', '--disable-slash-commands', '--strict-mcp-config', '--permission-mode', 'dontAsk', '--no-session-persistence'];
const TALKING = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'];
const NONE: Tokens = { input: 0, cached: 0, output: 0 };

const tokens = (usage: any = {}): Tokens => ({ input: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
                                               cached: usage.cache_read_input_tokens ?? 0, output: usage.output_tokens ?? 0 });

const PROGRAM = 'claude';

export const claude = ({ start, run, version, terminal }: Programs): MindKind => ({
  title: 'Claude Code',
  about: 'Your Claude subscription, or an Anthropic account.',
  site: 'https://claude.com/claude-code',
  noOwnTools: {
    how: 'Started with an empty list of tools (`--tools ""`), with the stage\'s server alone, and all else refused unasked (`dontAsk`).',
    shown: 'A test runs the program itself and looks at the tools it offers its model.',
  },
  npmPackage: '@anthropic-ai/claude-code',
  terminal: () => terminal(PROGRAM),
  app: { title: 'Claude', url: 'claude://code/new', folder: 'folder' },

  async setup() {
    const installed = await version(PROGRAM);
    if (!installed) return { there: false };
    const { out } = await run(PROGRAM, ['auth', 'status']);
    let status: { loggedIn?: boolean; email?: string; subscriptionType?: string } = {};
    try { status = JSON.parse(out); } catch { /* not logged in, or plain text */ }
    const plan = status.subscriptionType ? `Claude ${status.subscriptionType[0]!.toUpperCase()}${status.subscriptionType.slice(1)}` : '';
    return { there: true, version: installed, account: status.loggedIn ? [status.email, plan].filter(Boolean).join(' · ') || 'logged in' : undefined };
  },

  /** Claude Code opens the browser itself; the address it prints is for when it cannot. */
  async login() {
    const child = start(PROGRAM, ['auth', 'login', '--claudeai'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const done = new Promise<boolean>(resolve => {
      child.on('error', () => resolve(false));
      child.on('close', code => resolve(code === 0));
    });
    const url = await new Promise<string | null>(resolve => {
      let said = '';
      const heard = (chunk: Buffer) => {
        said += chunk;
        const found = /https:\/\/\S+/.exec(said);
        if (found) resolve(found[0]);
      };
      child.stdout!.on('data', heard);
      child.stderr!.on('data', heard);
      setTimeout(() => resolve(null), 5000);
      void done.then(() => resolve(null));
    });
    return { url, done };
  },

  async logout() {
    await run(PROGRAM, ['auth', 'logout']);
  },

  /** Asked as its IDE integrations ask: the answer to `initialize` lists the models and the account. */
  providers() {
    return new Promise((resolve, reject) => {
      const process = start(PROGRAM, [...TALKING, ...BARE], { stdio: ['pipe', 'pipe', 'ignore'] });
      const done = (error: Error | null, providers?: Provider[]) => {
        clearTimeout(late);
        process.kill();
        if (error) reject(error);
        else resolve(providers!);
      };
      const late = setTimeout(() => done(new Error('did not answer')), 30_000);
      process.on('error', error => done(error));
      lines(process.stdout!, line => {
        let event;
        try { event = JSON.parse(line); } catch { return; }
        if (event.type !== 'control_response') return;
        const { account } = event.response?.response ?? {};
        if (!account?.subscriptionType && !account?.apiProvider) return done(new Error('not logged in'));
        const offered: { value: string; resolvedModel?: string; displayName: string; description?: string }[] = event.response?.response?.models ?? [];
        // "default" is no model: what it resolves to is the usual one.
        const usual = offered.find(model => model.value === 'default')?.resolvedModel;
        const models = offered.filter(model => model.value !== 'default').map(model => ({
          id: model.value, title: model.displayName, about: model.description ?? '', usual: !!usual && model.resolvedModel === usual }));
        done(null, [{ id: 'anthropic', title: 'Claude', models }]);
      });
      process.stdin!.write(JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } }) + '\n');
    });
  },

  wake(waking) {
    const config = { mcpServers: waking.tools ? { world: { type: 'http', url: waking.tools } } : {} };
    const process = start(PROGRAM, [
      ...TALKING, ...BARE,
      '--system-prompt', waking.knows,
      ...(waking.model ? ['--model', waking.model] : []),
      '--mcp-config', JSON.stringify(config), ...(waking.tools ? ['--allowedTools', 'mcp__world'] : []),
      '--thinking-display', 'summarized',
      '--include-partial-messages',
      ...(waking.compactAt ? ['--autocompact', String(waking.compactAt)] : []),
    ], { cwd: waking.folder, stdio: ['pipe', 'pipe', 'pipe'] });
    watch(process, waking);
    // Who pays, the init event says: no API key means a subscription.
    let paid: 'api' | 'subscription' | undefined;
    // Usage is counted from the stream of each message to the AI: its start says the input, its end the output.
    let counted = NONE;
    const used = (usage: any, from: Tokens) => {
      const now = tokens(usage), seen = { input: Math.max(now.input, from.input), cached: Math.max(now.cached, from.cached), output: Math.max(now.output, from.output) };
      const added = { input: seen.input - from.input, cached: seen.cached - from.cached, output: seen.output - from.output };
      if (added.input || added.cached || added.output) waking.used?.({ ...added, paid });
      counted = seen;
    };
    lines(process.stdout!, line => {
      let event;
      try { event = JSON.parse(line); } catch { return waking.transcript(line); }
      if (event.type !== 'stream_event' || waking.streamed) waking.transcript(line);
      if (event.type === 'stream_event') {
        const streamed = event.event ?? {};
        if (streamed.type === 'message_start') used(streamed.message?.usage, NONE);
        else if (streamed.type === 'message_delta' && streamed.usage) used(streamed.usage, counted);
      } else if (event.type === 'assistant') {
        for (const part of event.message?.content ?? []) {
          if (part.type === 'thinking' && part.thinking?.trim()) waking.thinks(part.thinking.trim());
          if (part.type === 'text' && part.text?.trim()) waking.writes(part.text.trim());
        }
      } else if (event.type === 'system' && event.subtype === 'compact_boundary') {
        const before = event.compact_metadata?.pre_tokens;
        waking.compacted?.(typeof before === 'number' ? before : undefined);
      } else if (event.type === 'system' && event.subtype === 'api_retry') {
        waking.retried?.(String(event.error ?? event.error_status ?? 'unknown'));
      } else if (event.type === 'system' && event.subtype === 'init') {
        paid = event.apiKeySource === 'none' ? 'subscription' : 'api';
      } else if (event.type === 'result') {
        if (event.is_error) waking.broke?.(String(event.result || event.errors?.join(' ') || event.subtype));
        waking.stopped();
      }
    });
    const tell = (text: string) => {
      process.stdin!.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
    };
    tell(waking.brief);
    return { tell, end: () => process.kill() };
  },
});
