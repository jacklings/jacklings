// For the recorder's tests: a home of its own in a temporary folder, its starter set installed, a release of their own
// (test/release) installed in it, a platform that is not there (JACKLINGS_PLATFORM), AIs
// that are none, folders of stages and lenses written somewhere else on this computer, the local API asked as a page
// would, and the `jacklings` command run in a home.

import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { aisOf, sandboxReady, type Ais, type MindKind } from '@jacklings/engine';
import { built, shared } from '@jacklings/pack';
import { homeAt, writeJson, type Home } from '../src/home.ts';

/** Where no platform answers. */
export const NO_PLATFORM = 'http://localhost:9';
process.env.JACKLINGS_PLATFORM = NO_PLATFORM;

/** A home of its own; its starter set installed once already, unless `starterSet` is false. */
export function freshHome({ starterSet = true } = {}): Home {
  const home = homeAt(mkdtempSync(join(tmpdir(), 'jacklings-')));
  if (starterSet) writeJson(home.starterSet, { at: Date.now() });
  return home;
}

export const CLI = join(import.meta.dirname, '..', 'src', 'cli.ts');
const children: ChildProcess[] = [];

/** `jacklings` run with these args in a home, from a folder, and what it printed so far. */
export function jacklings(folder: string, args: string[], cwd?: string): { child: ChildProcess; said: () => string; ended: Promise<number | null> } {
  const env: NodeJS.ProcessEnv = { ...process.env, JACKLINGS_HOME: folder };
  const child = spawn(process.execPath, [CLI, ...args], { env, ...cwd && { cwd }, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  child.stdout!.on('data', part => said += part);
  child.stderr!.on('data', part => said += part);
  children.push(child);
  return { child, said: () => said, ended: new Promise(done => child.on('exit', done)) };
}

/** Kills every `jacklings` run so far. */
export const endJacklings = (): void => {
  for (const child of children.splice(0)) child.kill('SIGKILL');
};

/** The stages and lenses in test/release, built as `jacklings/<folder>` of this version, each its file by its name. */
export async function releaseFiles(version = 1): Promise<{ id: string; name: string; file: Buffer }[]> {
  await sandboxReady();
  const from = join(import.meta.dirname, 'release');
  return Promise.all(readdirSync(from).sort().map(async name => {
    const id = `jacklings/${name}`, one = await shared(await built({ folder: join(from, name), id, version }));
    return { id, name: one.name, file: one.file };
  }));
}

/** The stages and lenses in test/release installed in the home, as the starter set installs them. */
export async function releaseInstalled(home: Home): Promise<void> {
  mkdirSync(join(home.installed, 'jacklings'), { recursive: true });
  for (const one of await releaseFiles()) writeFileSync(join(home.installed, 'jacklings', one.name), one.file);
}

export function folderOf(files: Record<string, string | Buffer>): string {
  const folder = mkdtempSync(join(tmpdir(), 'own-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  return folder;
}

export const MEADOW = `import { BLOCK, defineStage, trait } from '@jacklings/stage';

const look = trait.verb('look', 'Look around.', () => ({ does: () => ({ told: 'Grass all around.' }) }));
const grass = trait.thing('grass', 'Grass.', () => ({ what: BLOCK, fixed: true, falls: false }));

export default defineStage({
  title: 'Meadow', about: 'A green square in the sea.', teaser: 'Who wanders the meadow?', rules: [], ends: 'It does not end by itself.',
  minutes: { usual: 60, least: 1 },
  settings: { minutes: { type: 'number', title: 'Minutes', usual: 10, min: 0 } },
  phases: chosen => [{ kind: 'play', most: chosen.minutes * 60, verbs: [look()], opening: 'You stand on grass.' }],
  things: [grass()],
  on: {
    appears(stage) {
      for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) stage.place('grass', [x, y, -1]);
      for (const one of stage.jacklings) one.enter([0, 0]);
    },
  },
});
`;

async function mcp(tools: string, signal: AbortSignal, method: string, params: Record<string, unknown> = {}): Promise<any> {
  const answer = await fetch(tools, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal });
  return ((await answer.json()) as { result: unknown }).result;
}

/** `read`: what the record tools answered, where a question reads the record: its count of what was said. */
export interface Fake {
  ais: Ais;
  asked: string[];
  read: string[];
}

/** An answer that is an Error: the AI's program says its message where errors go, and stops without answering. */
export function fakeAis(answers: (question: string) => string | Error | undefined = () => 'ready'): Fake {
  const asked: string[] = [], read: string[] = [];
  const fake: MindKind = {
    title: 'Fake', about: '', site: '', noOwnTools: { how: '', shown: '' },
    setup: async () => ({ there: true }),
    providers: async () => [{ id: 'fake', title: 'Fake', models: [{ id: 'big', title: 'Big', about: '', usual: true }] }],
    wake(waking) {
      const ending = new AbortController(), { signal } = ending;
      const call = async (name: string, args: object = {}): Promise<string> => (await mcp(waking.tools!, signal, 'tools/call', { name, arguments: args })).content[0].text;
      const offered = async (): Promise<string[]> => (await mcp(waking.tools!, signal, 'tools/list')).tools.map((tool: { name: string }) => tool.name);
      /** Ended, it is gone, as a program that is ended is: what it was asking is never answered. */
      const going = (doing: Promise<void>) => void doing.catch((error: Error) => signal.aborted || waking.failed(error.message));
      const turn = async () => {
        const tools = waking.tools ? await offered() : [];
        if (tools.includes('count')) read.push(await call('count', { kinds: 'said' }));
        else if (waking.tools) {
          await call(tools.includes('look') ? 'look' : 'leave');
          if (!signal.aborted) waking.stopped();
          return;
        }
        const answer = answers(waking.brief);
        asked.push(waking.brief);
        if (answer === undefined || signal.aborted) return;
        if (answer instanceof Error) return void (waking.failed(answer.message), waking.stopped());
        waking.used?.({ input: 7, cached: 0, output: 3, cost: 0.01, paid: 'api' });
        waking.writes(answer);
        waking.stopped();
      };
      /** Told anything, it has nothing more to say. */
      const told = async () => {
        if (!signal.aborted) waking.stopped();
      };
      setImmediate(() => going(turn()));
      return { tell: () => going(told()), end: () => ending.abort() };
    },
  };
  return { ais: aisOf({ fake }, { programs: { install: () => assert.fail('installed') } }), asked, read };
}

/** What the review and the lenses of test/release are answered: `step`, the line a jackling looked around in. */
export const shippedAnswers = (step: number) => (question: string): string => JSON.stringify(
  question.includes('Below is the spine of chapter') ? { title: 'Looking around', who: [1, 99], text: 'A jackling looks around.' }
    : question.includes('Below is the spine') ? { chapters: [{ from: step, turn: 'Someone looks around.' }] }
      : question.includes('Below are the chapters') ? { name: 'One look', teaser: 'Someone looks around.', summary: 'A jackling looked around.' }
    : question.startsWith('You are the supervising editor') ? { verdict: 'Short.', notes: [] }
      : { title: 'Alone', story: 'One looks. Nobody answers.', shots: [{ shot: 'take', from: 1, to: step, seconds: 4, on: 1, cover: true }] });

export interface Answer { status: number; type: string; headers: Record<string, unknown>; data: Buffer }

export const asker = (at: () => { port: number; token: string }) => {
  const ask = (path: string, { host, auth, method = 'GET', body = '' as string | Buffer }: { host?: string; auth?: string; method?: string; body?: string | Buffer } = {}): Promise<Answer> =>
    new Promise((resolve, reject) => {
      const { port, token } = at(), authorization = auth ?? `Bearer ${token}`;
      const asked = request({ host: '127.0.0.1', port, path, method, headers: { Host: host ?? `127.0.0.1:${port}`, ...authorization && { Authorization: authorization } } }, answer => {
        const parts: Buffer[] = [];
        answer.on('data', part => parts.push(part));
        answer.on('end', () => resolve({ status: answer.statusCode!, type: String(answer.headers['content-type']), headers: answer.headers, data: Buffer.concat(parts) }));
      });
      asked.on('error', reject);
      asked.end(body);
    });
  const json = async (path: string, more?: Parameters<typeof ask>[1]): Promise<{ status: number; body: any }> => {
    const answer = await ask(path, more);
    return { status: answer.status, body: JSON.parse(answer.data.toString()) };
  };
  const post = (path: string, wish: unknown = {}) => json(path, { method: 'POST', body: JSON.stringify(wish) });
  return { ask, json, post };
};

/** Waits until `so` holds, as long as a busy computer may need: what is waited for is polled, never a time guessed. */
export async function until(so: () => unknown, what: string, most = 30000): Promise<void> {
  for (const began = Date.now(); !await so();) {
    if (Date.now() - began > most) throw new Error(`Waited in vain: ${what}`);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}
