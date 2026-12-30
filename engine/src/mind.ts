// What every AI program's adapter (a "mind") is: one process per jackling, told things and heard.
// A role's model is "<mind>/<model as the mind names it>": claude/opus. Models are asked from each AI, never listed here.

import type { ChildProcess } from 'node:child_process';
import type { Readable } from 'node:stream';
import { added, NO_USAGE, type Usage } from '@jacklings/scene';
import type { Saving } from '@jacklings/record';
import type { Terminal } from './programs.ts';

export interface Waking {
  /** Empty: the program's usual one. */
  model: string;
  knows: string;
  brief: string;
  /** The address of the stage's tools (MCP over HTTP). */
  tools?: string;
  folder: string;
  thinks(text: string): void;
  writes(text: string): void;
  stopped(): void;
  /** A line of what the program says, as it says it. */
  transcript(line: string): void;
  failed(text: string): void;
  /** The program itself says that it cannot go on: an error in place of an answer, tried again or not to be, or it ended unasked. Why, in its own words. */
  broke?(why: string): void;
  /** Tokens since it last said. */
  used?(usage: Spent): void;
  /** In tokens (see COMPACT_AT). */
  compactAt?: number;
  /** `before`: the conversation's size until then, if known. */
  compacted?(before?: number): void;
  retried?(why: string): void;
  /** `heard` also comes while an answer is being written. */
  streamed?: boolean;
}

/** An estimate, no bill. `cost` and `paid` stay on this computer. */
export interface Spent extends Usage { cost?: number; paid?: 'api' | 'subscription' | 'local' }

/** At least 100 000: the smallest Claude Code takes. */
export const COMPACT_AT: Record<Saving, number | undefined> = { none: undefined, low: 250_000, medium: 150_000, high: 100_000 };

export const sum = (all: readonly Spent[]): Spent => all.reduce<Spent>((total, one) => ({
  ...added(total, one), ...(total.cost !== undefined || one.cost !== undefined) && { cost: (total.cost ?? 0) + (one.cost ?? 0) } }), NO_USAGE);

export interface Mind {
  tell(text: string): void;
  end(): void;
}

export interface AiModel {
  id: string;
  title: string;
  about: string;
  usual: boolean;
}

export interface Provider {
  id: string;
  title: string;
  models: AiModel[];
}

export interface Setup {
  /** Installed, or for local models: its server runs. */
  there: boolean;
  version?: string;
  account?: string;
}

/** An AI's own desktop app, opened by `url` with a query parameter, which `folder` names, for the folder's
 *  absolute path. */
export interface App { title: string; url: string; folder: string }

export interface MindKind {
  title: string;
  about: string;
  site: string;
  /** How its AI is started with no tools but the stage's, and what shows that it then has none; the recorder's README
   *  says both. An AI that cannot be is no mind: a tool that asks first is still one, and what a stage or a scene says is
   *  written by strangers. */
  noOwnTools: { how: string; shown: string };
  /** The npm package its program is installed from, by the computer's own npm: it needs Node.js then. */
  npmPackage?: string;
  /** How it is installed, where that is not from npm. */
  install?(): Promise<void>;
  local?: true;
  /** How a terminal starts this AI's own coding program, if it has one. */
  terminal?(): Terminal;
  app?: App;
  setup(): Promise<Setup>;
  /** `url`: where to log in, if the program does not open the browser itself. */
  login?(): Promise<{ url: string | null; done: Promise<boolean> }>;
  logout?(): Promise<void>;
  keys?: {
    providers(): Promise<string[]>;
    /** The providers a key is kept for. */
    kept(): Promise<string[]>;
    keep(provider: string, key: string): Promise<void>;
    forget(provider: string): Promise<void>;
  };
  /** Rejects if the program is missing or not logged in: why, in a few words ("not logged in"). */
  providers(): Promise<Provider[]>;
  wake(waking: Waking): Mind;
}

export const installs = (mind: MindKind): boolean => !!(mind.npmPackage || mind.install);

/** "codex/gpt-6.2-sol" as its mind and its model. */
export function parted(model: string): [kind: string, model: string] {
  const at = model.indexOf('/');
  return at < 0 ? [model, ''] : [model.slice(0, at), model.slice(at + 1)];
}

/** Of what a program says of its errors, the last lines, as a person reads them. */
const lastSaid = (said: string): string => said.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split('\n').map(line => line.trim()).filter(Boolean).slice(-3).join(' ');

/** Hears of its errors, and that it did not start or ended. */
export function watch(process: ChildProcess, { failed, broke }: Pick<Waking, 'failed' | 'broke'>): void {
  let said = '';
  process.stderr!.on('data', chunk => {
    said = (said + chunk).slice(-2000);
    failed(String(chunk));
  });
  process.on('error', error => {
    failed(`${error}\n`);
    broke?.(`Its program did not start: ${error.message}`);
  });
  process.on('close', code => broke?.(lastSaid(said) || `Its program ended${code === null ? '' : ` with code ${code}`}.`));
}

export function lines(stream: Readable, each: (line: string) => void): void {
  let rest = '';
  stream.on('data', chunk => {
    const all = (rest + chunk).split('\n');
    rest = all.pop()!;
    for (const line of all) if (line.trim()) each(line);
  });
}
