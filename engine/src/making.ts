// Runs a lens on a scene: gives it what other lenses made of the kinds it uses, answers its questions with an AI,
// keeps of what it made the kinds it says it makes, checks them against the record, and gives back the layer. A
// making cut off is taken up again with the answers it had. A question the AI does not answer is refused in REFUSED's
// words only: what broke on this computer stays on this side, as the cause.

import { recordHash, sha256, layerChecked, usageOf, type Layer, type LeftOut, type LensRun } from '@jacklings/scene';
import { fitted, forLens, isRefusal, keptOf, REFUSED, said, saidWhole, type Ask, type Finished, type LensDefinition, type Shape } from '@jacklings/host';
import { answeredObject, type Ais } from './ais.ts';
import { sum, type Spent } from './mind.ts';
import { whereOf } from './sandbox.ts';

/** Seconds an AI may say nothing before its call counts as stuck. */
export const QUIET = 120;

/** `tools`: the address of the record tools, where the question reads the record. */
export type Asker = (prompt: string, hears: { used(usage: Spent): void; retried(why: string): void; tools?: string; signal?: AbortSignal }) => Promise<string>;

export const asker = (ais: Ais, model: string, quiet = QUIET): Asker => (prompt, hears) => ais.ask(model, prompt, { ...hears, quiet: quiet * 1000 });

/** `question`: the hash of what was asked and in which shape. */
export interface Answered { question: string; answer: unknown }

export interface Call { question: string; seconds: number; retries?: string[]; stuck?: true; kept?: true }

export interface LensMaking {
  scene: Finished;
  lens: LensDefinition;
  /** Which lens runs, with which AI, focused on what. */
  run: LensRun;
  /** The lens's title, as its file says it. */
  title: string;
  build: string;
  /** Asks the run's AI; without it, a question is refused. */
  ask?: Asker;
  /** The address of the record tools of this scene, for a question that reads it; without, such a question is refused. */
  tools?: string;
  progress?(done: number, doing?: string): void;
  kept?: readonly Answered[];
  answered?(one: Answered): void;
  /** Why a question was refused, with what broke on this computer: for its log only. */
  trouble?(text: string): void;
  signal?: AbortSignal;
}

export interface LensResult {
  layer: Layer;
  dropped: number;
  /** What of its film did not point at the record. */
  leftOut: LeftOut[];
  usage?: Spent;
  calls: Call[];
}

const fenced = (text: string): string => text.trim().replace(/^```\w*\s*|\s*```$/g, '');

function shaped(shape: Shape, written: string): unknown {
  const plain = shape === 'number' || shape === 'switch' || Array.isArray(shape);
  const answer = fitted(shape, shape === 'text' ? written.trim() : plain ? JSON.parse(fenced(written)) : answeredObject(written));
  if (answer === undefined) throw new SyntaxError('The answer is not of the shape asked for.');
  return answer;
}

const refusalOf = (error: unknown): Error => (error instanceof Error && isRefusal(error.message) ? error : new Error(REFUSED.failed, { cause: error }));

export async function made({ scene, lens, run, title, build, ask: asker, tools, progress = () => {}, kept = [], answered, trouble, signal }: LensMaking): Promise<LensResult> {
  const used: Spent[] = [], calls: Call[] = [], known = new Map(kept.map(one => [one.question, one.answer])), refused: Error[] = [];
  const ending = new AbortController(), cutting = signal ? AbortSignal.any([signal, ending.signal]) : ending.signal;

  const asked = async (prompt: string, shape: Shape, reads: boolean): Promise<unknown> => {
    if (cutting.aborted) throw new Error(REFUSED.cut);
    const question = sha256(JSON.stringify(reads ? [prompt, shape, 'reads'] : [prompt, shape])), call: Call = { question, seconds: 0 }, began = Date.now();
    calls.push(call);
    if (known.has(question)) return (call.kept = true, known.get(question));
    if (!asker) throw new Error(REFUSED.none);
    if (reads && !tools) throw new Error(REFUSED.unread);
    for (let broken = 0, silent = 0; ;) {
      let written: string, answer: unknown;
      try {
        written = await asker(prompt, { used: usage => used.push(usage), retried: why => (call.retries ??= []).push(why), ...reads && { tools }, signal: cutting });
      } catch (error) {
        call.seconds = Math.round((Date.now() - began) / 1000);
        if (cutting.aborted || said(error) !== REFUSED.late) throw error;
        call.stuck = true;
        if (silent++) throw error;
        continue;
      }
      call.seconds = Math.round((Date.now() - began) / 1000);
      if (cutting.aborted) throw new Error(REFUSED.cut);
      try {
        answer = shaped(shape, written);
      } catch (error) {
        if (broken++) throw new Error(REFUSED.unfit, { cause: error });
        continue;
      }
      answered?.({ question, answer });
      return answer;
    }
  };
  const ask = (({ prompt, answer, reads }: { prompt: string; answer: Shape; reads?: true }) => asked(prompt, answer, reads === true).catch((error: unknown) => {
    const refusal = refusalOf(error);
    refused.push(refusal);
    trouble?.(`Refused: ${saidWhole(refusal)}\n`);
    throw new Error(refusal.message);
  })) as Ask;

  const making = Promise.resolve().then(() => lens.make({ scene: forLens(scene, { id: run.lens, uses: lens.uses ?? [] }), ask, ...run.focus && { focus: run.focus }, progress }));
  const cut = new Promise<never>((_, reject) => {
    const cutOff = () => reject(new Error(REFUSED.cut));
    if (signal?.aborted) cutOff();
    signal?.addEventListener('abort', cutOff, { once: true });
    ending.signal.addEventListener('abort', () => signal?.removeEventListener('abort', cutOff), { once: true });
  });
  const given = await Promise.race([making, cut]).catch(error => {
    if (signal?.aborted) throw new Error(REFUSED.cut);
    // A refusal comes back from the lens as its words only.
    const refusal = refused.find(one => said(one) === said(error));
    if (refusal) throw refusal;
    const where = whereOf(error);
    throw new Error(`The lens broke: ${said(error)}${where ? ` (${where})` : ''}`, { cause: error });
  }).finally(() => ending.abort());

  const { shows, dropped, leftOut } = layerChecked(keptOf(lens, given), scene.record, scene.looks), usage = used.length ? { ...sum(used), paid: used[0]!.paid } : undefined;
  return {
    layer: {
      lens: run.lens, title, build, of: recordHash(scene.record),
      made: { at: Date.now(), model: run.model, ...run.focus && { focus: run.focus }, ...usage && { usage: usageOf(usage) } },
      shows, ...given?.data !== undefined && { data: given.data },
    },
    dropped, leftOut, ...usage && { usage }, calls,
  };
}
