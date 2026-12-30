// The guest end of the wire: runs inside the sandbox, around a stage or a lens. Its built rules
// file starts it (see `start`). Nothing here is of Node or of a browser.

import type { Ask, LensDefinition } from './lens.ts';
import type { ExportedStage, Host, Jackling, Stage } from './stage.ts';
import { listedOf, refsOf, type Module } from './trait.ts';
import { BORDER, receiver, said, sender, stackOf, taken, type Described, type LensAbout, type StageData, type ToGuest, type ToHost, type Wire } from './wire.ts';

const isStage = (value: unknown): value is ExportedStage => typeof (value as ExportedStage | null)?.create === 'function';
const isLens = (value: unknown): value is LensDefinition => typeof (value as LensDefinition | null)?.make === 'function';

/** What its entry is: a stage or a lens, by what it exports by `default`; else a JackPack, whose traits it exports. `imported`: the modules of the other packages it imports. */
export function described(exports: Record<string, unknown>, imported: readonly Module[]): Described & { definition?: ExportedStage; lens?: LensDefinition } {
  const own = exports.default;
  if (isStage(own)) return { definition: own, stage: dataOf(own), traits: refsOf(own.traits, imported) };
  if (isLens(own)) return { lens: own, traits: [] };
  return { traits: [], jackpack: listedOf(exports, imported) };
}

const dataOf = ({ looks: _, verbs: __, phases: ___, create: ____, traits: _____, ...data }: ExportedStage): StageData => data;
const aboutOf = ({ make: _, ...about }: LensDefinition): LensAbout => about;

/** `imported`: the modules of the other packages it imports. */
export function guest(exports: Record<string, unknown>, imported: readonly Module[], wire: Wire): Wire {
  const host = sender<ToHost>(wire), { definition, lens, ...about } = described(exports, imported);
  const stages = new Map<number, Stage>(), timers = new Map<number, () => void>(), texts = new Map<number, () => string>();
  const questions = new Map<number, { answered(answer: unknown): void; refused(why: Error): void }>();
  let last = 0;

  const declared = (): ExportedStage => {
    if (!definition) throw new Error('This holds no stage.');
    return definition;
  };
  const stageOf = (stage: number): Stage => {
    const found = stages.get(stage);
    if (!found) throw new Error(`There is no stage ${stage}.`);
    return found;
  };

  const hostOf = (stage: number, began: number, minutes: number, jacklings: Jackling[]): Host => ({
    began, minutes, jacklings,
    write: line => host('write', stage, line),
    tell(who, text, how) {
      if (typeof text === 'string') return host('tell', stage, who, text, how);
      texts.set(++last, text);
      host('tell', stage, who, { later: last }, how);
    },
    because(line) {
      const scope = ++last;
      host('because', stage, scope, line);
      return () => host('closed', stage, scope);
    },
    begin: (kind, why) => host('begin', stage, kind, why),
    end: (kind, why) => host('end', stage, kind, why),
    copy: who => host('copy', stage, who),
    mind: (setting, first, placed) => host('mind', stage, setting, first, placed),
    random: () => host('random', stage),
    now: () => host('now', stage),
    left: () => host('left', stage),
    quiet: () => host('quiet', stage),
    after(seconds, what) {
      const timer = ++last;
      timers.set(timer, what);
      host('after', stage, timer, seconds);
      return () => { if (timers.delete(timer)) host('cancel', stage, timer); };
    },
  });

  return receiver<ToGuest>({
    describe: () => ({ ...about, ...lens && { lens: aboutOf(lens) } }),
    looks: chosen => declared().looks(chosen),
    verbs: chosen => declared().verbs(chosen),
    phases: (chosen, minutes) => declared().phases(chosen, minutes),
    create(stage, chosen, began, minutes, jacklings) { stages.set(stage, declared().create(chosen, hostOf(stage, began, minutes, jacklings))); },
    scenery: stage => stageOf(stage).scenery(),
    briefing: (stage, who) => stageOf(stage).briefing(who),
    opening: (stage, who) => stageOf(stage).opening(who),
    senses: (stage, who) => stageOf(stage).senses?.(who),
    offered: (stage, who) => Object.fromEntries(Object.entries(stageOf(stage).tools(who)).map(([name, { about, args, secret }]) => [name, { about, args, secret }])),
    act(stage, later, who, tool, args, line) {
      const answer = stageOf(stage).act(who, tool, args, line);
      if (!('then' in answer)) return { answer };
      answer.then(given => host('acted', later, given), error => host('failed', later, said(error), stackOf(error)));
      return { later: true };
    },
    begins: (stage, phase, why, run) => stageOf(stage).begins?.(phase, why, run),
    starts: (stage, phase) => !!stageOf(stage).starts?.(phase),
    ends: (stage, by, why) => stageOf(stage).ends?.(by, why) || undefined,
    outcome: stage => stageOf(stage).outcome(),
    quieted: stage => stageOf(stage).quieted?.(),
    compacted: (stage, who) => stageOf(stage).compacted?.(who),
    timer: timer => taken(timers, timer)?.(),
    text: text => taken(texts, text)?.() ?? '',
    make(making, given) {
      if (!lens) throw new Error('This holds no lens.');
      const ask = (question => new Promise((answered, refused) => {
        questions.set(++last, { answered, refused });
        host('ask', making, last, question.prompt, question.answer, ...question.reads === true ? [true as const] : []);
      })) as Ask;
      Promise.resolve().then(() => lens.make({ ...given, ask, progress: (done, doing) => host('progress', making, Number.isFinite(done) ? done : 0, doing) }))
        .then(made => host('made', making, made), error => host('broke', making, said(error), stackOf(error)));
    },
    answered: (question, answer) => taken(questions, question)?.answered(answer),
    refused: (question, why) => taken(questions, question)?.refused(new Error(why)),
  }, { withStack: true });
}

export function start(exports: Record<string, unknown>, imported: readonly Module[] = []): void {
  const border = globalThis as unknown as Record<string, Wire>;
  border[BORDER.toGuest] = guest(exports, imported, message => border[BORDER.toHost]!(message));
}
