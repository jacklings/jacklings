// The wire through the sandbox: only JSON crosses, one call at a time, each answered at once. A wire is
// entered again while it is busy, and a guest's pending promises run once the outermost call is back.

import type { Looks } from '@jacklings/looks';
import type { Ending } from '@jacklings/record';
import type { Layer } from '@jacklings/scene';
import type { LensDefinition, LensMade, LensScene, Making, Shape } from './lens.ts';
import type { ActAnswer, Briefing, Settings, Jackling, Scenery, Phase, Placed, Run, StageDefinition, Telling, Tool, VerbAbout, Written } from './stage.ts';
import type { TraitAbout, TraitRef } from './trait.ts';

/** A message as JSON in, its answer as JSON out. */
export type Wire = (message: string) => string;

export const BORDER = { toHost: 'jacklingsToHost', toGuest: 'jacklingsToGuest' } as const;

export type StageData = Omit<StageDefinition<Settings>, 'looks' | 'verbs' | 'phases' | 'create'>;
export type LensAbout = Omit<LensDefinition, 'make'>;

/** What is built: a stage with the traits it has, a lens, or a JackPack with the traits it lists. */
export interface Described { stage?: StageData; lens?: LensAbout; traits: TraitRef[]; jackpack?: TraitAbout[] }

type Chosen = Record<string, any>;

/** `stage`: the number the host gave a stage when it had it made. */
export interface ToGuest {
  describe(): Described;
  looks(chosen: Chosen): Looks;
  verbs(chosen: Chosen): Record<string, VerbAbout>;
  phases(chosen: Chosen, minutes: number): Phase[];
  create(stage: number, chosen: Chosen, began: number, minutes: number, jacklings: Jackling[]): void;
  scenery(stage: number): Scenery;
  briefing(stage: number, who: number): Briefing;
  opening(stage: number, who: number): string;
  senses(stage: number, who: number): string | undefined;
  offered(stage: number, who: number): Record<string, Tool>;
  /** `later`: the number the host knows the answer by, should it come later (see ToHost.acted). */
  act(stage: number, later: number, who: number, tool: string, args: Record<string, unknown>, line: number): { answer: ActAnswer } | { later: true };
  begins(stage: number, phase: Phase, why: string | undefined, run: Run): void;
  starts(stage: number, phase: Phase): boolean;
  ends(stage: number, by: Ending, why: string): string | undefined;
  outcome(stage: number): string;
  quieted(stage: number): void;
  compacted(stage: number, who: number): void;
  timer(timer: number): void;
  /** A jackling reads what it is told: the text. */
  text(text: number): string;
  make(making: number, given: Pick<Making, 'scene' | 'focus'>): void;
  answered(question: number, answer: unknown): void;
  refused(question: number, why: string): void;
}

export interface ToHost {
  write(stage: number, line: Written): number;
  tell(stage: number, who: number, text: string | { later: number }, how?: Telling): void;
  /** `scope`: the number the guest closes it by. */
  because(stage: number, scope: number, line?: number): void;
  closed(stage: number, scope: number): void;
  begin(stage: number, kind: string, why?: string): void;
  end(stage: number, kind: string, why: string): boolean;
  copy(stage: number, who: number): Jackling;
  mind(stage: number, setting: string, first: Briefing, placed?: Placed): number;
  random(stage: number): number;
  now(stage: number): number;
  left(stage: number): number | null;
  quiet(stage: number): boolean;
  after(stage: number, timer: number, seconds: number): void;
  cancel(stage: number, timer: number): void;
  /** A tool that said `later` has its answer, or broke (`stack`: where). */
  acted(later: number, answer: ActAnswer): void;
  failed(later: number, why: string, stack?: string): void;
  ask(making: number, question: number, prompt: string, answer: Shape, reads?: true): void;
  progress(making: number, done: number, doing?: string): void;
  made(making: number, made: LensMade): void;
  broke(making: number, why: string, stack?: string): void;
}

type Asked<Side, Ask extends keyof Side> = Side[Ask] extends (...args: infer Args) => unknown ? Args : never;
type Answered<Side, Ask extends keyof Side> = Side[Ask] extends (...args: never[]) => infer Result ? Result : never;

export interface WireKind<Is> { called: string; is(value: unknown): value is Is }

type WireKinds<Args extends unknown[]> = Required<{ [At in keyof Args]: WireKind<Args[At]> }>;
/** For each thing asked, what each of its arguments must be. */
export type Takes<Side> = { [Ask in keyof Side]: WireKinds<Asked<Side, Ask>> };

export const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** What an error says with all that caused it: for this computer's own log, never for a sandbox or a file that goes along. */
export function saidWhole(error: unknown): string {
  const all: string[] = [];
  for (let one = error, depth = 0; one !== undefined && depth < 10; one = one instanceof Error ? one.cause : undefined, depth++)
    if (said(one).trim() !== all.at(-1)) all.push(said(one).trim());
  return all.join(' ');
}
/** What broke, by its kind (`TypeError: …`), then where: QuickJS gives its stack without the first, Node with it. */
export const stackOf = (error: unknown): string | undefined => {
  if (!(error instanceof Error)) return undefined;
  const lines = (error.stack ?? '').split('\n'), at = lines.findIndex(line => /^\s*at /.test(line));
  return [`${error.name}: ${error.message}`, ...at < 0 ? [] : lines.slice(at)].join('\n');
};

export const thrown = (why: string, stack?: string): Error => Object.assign(new Error(why), stack && { stack });

/** What is missing at the end of a call is left out, so it is missing there too. `broken`: the error of what broke over there. */
export const sender = <Side>(wire: Wire, broken = thrown) => <Ask extends keyof Side & string>(ask: Ask, ...args: Asked<Side, Ask>): Answered<Side, Ask> => {
  const given: unknown[] = [...args];
  while (given.length && given.at(-1) === undefined) given.pop();
  const reply = JSON.parse(wire(JSON.stringify({ ask, args: given }))) as { answer?: unknown; error?: string; stack?: string };
  if (reply.error !== undefined) throw broken(reply.error, reply.stack);
  return reply.answer as Answered<Side, Ask>;
};

/** Takes what was kept under a number: it is kept for once. */
export const taken = <Kept>(kept: Map<number, Kept>, id: number): Kept | undefined => {
  const found = kept.get(id);
  kept.delete(id);
  return found;
};

/** What breaks here is thrown over there. `takes`: what the other side is held to send. */
export const receiver = <Side>(does: Side, { takes, withStack = false }: { takes?: Takes<Side>; withStack?: boolean } = {}): Wire => message => {
  try {
    const { ask, args } = JSON.parse(message) as { ask: string; args: unknown[] };
    if (!Object.hasOwn(does as object, ask)) throw new Error(`Nothing here answers "${ask}".`);
    for (const [at, kind] of ((takes as Record<string, WireKind<unknown>[]> | undefined)?.[ask] ?? []).entries())
      if (!kind.is(args[at])) throw new Error(`"${ask}" takes ${kind.called} as argument ${at + 1}, not ${JSON.stringify(args[at]) ?? 'nothing'}.`);
    return JSON.stringify({ answer: (does as Record<string, (...args: unknown[]) => unknown>)[ask]!(...args) });
  } catch (error) {
    return JSON.stringify({ error: said(error), stack: withStack ? stackOf(error) : undefined });
  }
};
