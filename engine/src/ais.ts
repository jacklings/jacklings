// The AIs of this computer: every mind there is, the models each offers right now, and one
// question to one of them, without a stage.

import { REFUSED, said } from '@jacklings/host';
import { handled } from './handled.ts';
import type { App, Mind, MindKind, Provider, Spent } from './mind.ts';
import { parted } from './mind.ts';
import { nodeOf, type NodeSetup } from './node.ts';
import { claude } from './minds/claude.ts';
import { codex } from './minds/codex.ts';
import { gemini } from './minds/gemini.ts';
import { llamacpp, lmstudio, ollama } from './minds/local.ts';
import { pi } from './minds/pi.ts';
import { neutralFolder, programsIn, type Programs, type Terminal } from './programs.ts';

export interface Asking {
  knows?: string;
  /** The address of tools it may use while it answers (MCP over HTTP). */
  tools?: string;
  used?(usage: Spent): void;
  /** Milliseconds it has to answer. */
  most?: number;
  /** Milliseconds it may say nothing. */
  quiet?: number;
  retried?(why: string): void;
  signal?: AbortSignal;
}

/** An AI of this computer: `ready` it can think now, else `why` not, in a few words. `terminal`: how to start its coding program, when it has one installed.
 *  `app`: its own desktop app, when one is there to open its link. */
export interface Thinker { kind: string; title: string; local: boolean; ready: boolean; why?: string; providers: Provider[]; terminal?: Terminal; app?: App }

export interface Ais {
  kinds: Record<string, MindKind>;
  /** Every AI there could be, ready or not. */
  available(): Promise<Thinker[]>;
  usualModel(): Promise<string | null>;
  /** From npm, refused where Node.js is not there, or its own way. */
  install(kind: string): Promise<void>;
  /** Refused in the words of REFUSED; what the AI's program said is the error's cause. */
  ask(model: string, question: string, asking?: Asking): Promise<string>;
}

const NEEDS_NODE = 'needs Node.js';

/** `nodeEnough`: asked only of an AI that is not there. */
async function readiness(mind: MindKind, nodeEnough: () => Promise<boolean>): Promise<Pick<Thinker, 'ready' | 'why' | 'providers'> & { there: boolean }> {
  try {
    const providers = (await mind.providers()).filter(provider => provider.models.length);
    return { there: true, ...providers.length ? { ready: true, providers } : { ready: false, why: 'no model', providers } };
  } catch (error) {
    const { there } = await mind.setup().catch(() => ({ there: false }));
    const missing = mind.local ? 'not running' : mind.npmPackage && !await nodeEnough() ? NEEDS_NODE : 'not installed';
    return { there, ready: false, why: there ? said(error) : missing, providers: [] };
  }
}

/** The model a jackling nobody chose one for gets: the first ready AI's usual one. */
export function usualOf(thinkers: readonly Thinker[]): string | null {
  const first = thinkers.find(one => one.ready), models = first?.providers.flatMap(provider => provider.models) ?? [];
  const model = models.find(found => found.usual) ?? models[0];
  return first && model ? `${first.kind}/${model.id}` : null;
}

/** `programs`: what installs an npm package; `node`: Node.js of this computer; `opens`: whether an app of this computer opens a link. */
export interface AisWorld {
  programs: Pick<Programs, 'install'>;
  node?: Pick<NodeSetup, 'state'>;
  opens?(link: string): Promise<boolean>;
}

export function aisOf(kinds: Record<string, MindKind>, { programs, node = nodeOf(), opens = handled }: AisWorld): Ais {
  const nodeEnough = async () => (await node.state()).enough;
  const appOf = async (app?: App) => (app && await opens(app.url) ? app : undefined);
  const available: Ais['available'] = () => {
    const nodeSeen = once(nodeEnough);
    return Promise.all(Object.entries(kinds).map(async ([kind, mind]) => {
      const [{ there: installed, ...state }, app] = await Promise.all([readiness(mind, nodeSeen), appOf(mind.app)]);
      return { kind, title: mind.title, local: !!mind.local, ...state, ...installed && mind.terminal && { terminal: mind.terminal() }, ...app && { app } };
    }));
  };
  return {
    kinds, available,
    usualModel: async () => usualOf(await available()),

    async install(kind) {
      const mind = Object.hasOwn(kinds, kind) ? kinds[kind] : undefined;
      if (!mind) throw new Error(`There is no AI "${kind}".`);
      if (mind.npmPackage) {
        if (!await nodeEnough()) throw new Error(`Installing ${mind.title} needs Node.js.`);
        return programs.install(mind.npmPackage);
      }
      if (!mind.install) throw new Error(`Jacklings does not install ${mind.title}: get it at ${mind.site}`);
      return mind.install();
    },

    ask(model, question, { knows = '', tools, used, most, quiet, retried, signal }: Asking = {}) {
      const [kind, named] = parted(model), mind = kinds[kind];
      if (!mind) return Promise.reject(new Error(REFUSED.none, { cause: `There is no mind "${kind}".` }));
      if (signal?.aborted) return Promise.reject(new Error(REFUSED.cut));
      return new Promise((resolve, reject) => {
        const written: string[] = [], troubles: string[] = [];
        let silent: ReturnType<typeof setTimeout> | undefined;
        const over = (why?: Error) => {
          clearTimeout(late);
          clearTimeout(silent);
          signal?.removeEventListener('abort', cut);
          me.end();
          if (why) reject(why);
          else if (written.length) resolve(written.join('\n\n'));
          else reject(troubles.length ? new Error(REFUSED.failed, { cause: troubles.join('') }) : new Error(REFUSED.empty));
        };
        const cut = () => over(new Error(REFUSED.cut));
        const late = most ? setTimeout(() => over(new Error(REFUSED.late)), most) : undefined;
        const stirred = () => {
          clearTimeout(silent);
          if (quiet) silent = setTimeout(() => over(new Error(REFUSED.late)), quiet);
        };
        stirred();
        const me: Mind = mind.wake({
          model: named, knows, brief: question, ...tools && { tools }, folder: neutralFolder(),
          thinks: () => {}, transcript: stirred, writes: text => written.push(text), failed: text => troubles.push(text), used, streamed: !!quiet,
          retried: why => { stirred(); retried?.(why); },
          stopped: () => over(),
        });
        signal?.addEventListener('abort', cut, { once: true });
      });
    },
  };
}

export function aisIn(folder: string): Ais {
  const programs = programsIn(folder);
  return aisOf({ claude: claude(programs), codex: codex(programs), gemini: gemini(programs), pi: pi(programs), ollama, lmstudio, llamacpp }, { programs });
}

/** Calls `ask` once, when first asked, and answers each with what it answered. */
const once = <Answer>(ask: () => Promise<Answer>): (() => Promise<Answer>) => {
  let answer: Promise<Answer> | undefined;
  return () => answer ??= ask();
};

/** The largest whole {…} in an answer; of equals the last, as a correction comes after. */
export function answeredObject(answer: string): Record<string, unknown> {
  const found: string[] = [];
  for (let from = 0; from < answer.length;) {
    let depth = 0, start = -1, inString = false, escaped = false, i = from;
    for (; i < answer.length; i++) {
      const c = answer[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === '"') inString = false;
      } else if (c === '"' && depth) inString = true;
      else if (c === '{' && !depth++) start = i;
      else if (c === '}' && depth && !--depth) found.push(answer.slice(start, i + 1));
    }
    // A brace left open (a stray "{" in prose) hid what came after it: again from just past it.
    from = depth ? start + 1 : answer.length;
  }
  let best: Record<string, unknown> | undefined, size = -1;
  for (const candidate of found) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && candidate.length >= size) {
        best = parsed as Record<string, unknown>;
        size = candidate.length;
      }
    } catch { /* not this one */ }
  }
  if (!best) throw new SyntaxError(`No JSON object in the answer: ${answer.slice(0, 200)}`);
  return best;
}
