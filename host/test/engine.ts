// A stand-in for the engine, as small as the host interface lets it be: it owns the record, holds the
// time by hand and keeps what the jacklings have not read yet. What it does is what `Host` and `Stage` say.
// Like the owner's cases, which are pieces of a scene, it leaves out the line that begins the first phase.
// Its jacklings are given as it is made; who enters, and when, the stage says.

import { JACKLING, STAGE, checking, type Line } from '@jacklings/record';
import { type ActAnswer, type Host, type Jackling, type Phase, type Run, type Stage, type StageDefinition, type Telling } from '../src/index.ts';
import { markOf, type Ending } from '@jacklings/record';

type Unplaced<Of> = Of extends unknown ? Omit<Of, 't' | 'of'> : never;
type Happening = Unplaced<Exclude<Line, { type: 'start' }>>;

interface Unread extends Telling { text: string | (() => string); of: number | undefined }

/** One of its jacklings, and what it is told first as it enters. */
export type Given = Partial<Jackling> & { told?: string };

export const BEGAN = 1_800_000_000_000;
const MINUTES = 60;

export function engine(definition: StageDefinition, chosen: Record<string, unknown> = {}, seed = 7, given: Given[] = [{}]) {
  const lines: Line[] = [], unread = new Map<number, Unread[]>(), answered = new Map<number, number>();
  let timers: { at: number; order: number; what: () => void }[] = [];
  let now = 0, cause: number | undefined, state = seed, set = 0, phase = 0;
  const jacklings: Jackling[] = [], greetings = new Map<number, string>(), sound = checking();
  for (const [at, { told = 'You wake up.', ...own }] of given.entries()) {
    const one: Jackling = { id: at + 1, role: 'ringer', model: '', prompt: '', name: `Ringer ${at + 1}`, ...own };
    jacklings.push(one);
    greetings.set(one.id, told);
  }

  const add = (line: Happening): number => lines.push(sound.take({ ...line, t: now, ...cause !== undefined && { of: cause } })) - 1;
  const under = <Told>(line: number | undefined, what: () => Told): Told => {
    const was = cause;
    cause = line;
    try { return what(); } finally { cause = was; }
  };
  const tell = (who: number, text: string, secret?: true): number => {
    if (cause !== undefined && answered.get(cause) === who) throw new Error(`Act ${cause} is answered: what jackling ${who} is told now is of another line.`);
    return add({ type: 'told', who, text, ...secret && { secret } });
  };
  const read = (who: number): string[] => (unread.get(who) ?? []).splice(0).map(({ text, of, secret }) => {
    if (typeof text === 'string') return text;
    const worked = text();
    if (worked) under(of, () => tell(who, worked, secret));
    return worked;
  }).filter(Boolean);

  const host: Host = {
    began: BEGAN,
    minutes: MINUTES,
    write(line) {
      const number = add(line), id = line.thing?.what === JACKLING ? Number(line.thing.id) : undefined;
      if (id !== undefined && line.type === 'enter') {
        unread.set(id, []);
        const greeting = greetings.get(id);
        greetings.delete(id);
        if (greeting) under(number, () => tell(id, greeting));
      }
      if (line.type === 'exit' && id !== undefined) unread.delete(id);
      return number;
    },
    jacklings,
    copy(who) {
      const copied = { ...jacklings.find(one => one.id === who)!, id: Math.max(...jacklings.map(one => one.id)) + 1 };
      jacklings.push(copied);
      greetings.set(copied.id, 'You wake up.');
      return copied;
    },
    tell(who, text, how = {}) {
      const mine = unread.get(who);
      if (!mine || (how.about !== undefined && mine.some(one => one.about === how.about))) return;
      if (typeof text === 'string') tell(who, text, how.secret);
      mine.push({ ...how, text, of: cause });
    },
    because(line) {
      if (line !== undefined && line >= lines.length) throw new Error(`There is no line ${line} to be the cause.`);
      const was = cause;
      cause = line;
      return () => { cause = was; };
    },
    begin: () => { throw new Error('This engine runs only the scene\'s line.'); },
    end: (_kind, why) => {
      next(why);
      return true;
    },
    random: () => (state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31,
    now: () => now,
    left: () => 300 - now,
    quiet: () => false,
    mind: () => { throw new Error('This engine has no hosts.'); },
    after(seconds, what) {
      const of = cause, timer = { at: now + Math.max(0, seconds), order: set++, what: () => under(of, what) };
      timers.push(timer);
      return () => { timers = timers.filter(other => other !== timer); };
    },
  };
  const stage: Stage = definition.create(chosen, host), phases = definition.phases(chosen, MINUTES);

  const runOf = (phase: Phase): Run => ({ going: [phase.kind], resumed: false, left: phase.most ?? MINUTES * 60 });

  /** The next phase of the scene's line begins: all are told what it tells, of its line. After the last, the scene ends. */
  function next(why: string): void {
    if (++phase === phases.length) {
      add({ type: 'change', thing: STAGE, now: { ended: stage.outcome() } });
      return;
    }
    const line = add({ type: 'change', thing: STAGE, now: { phase: phases[phase]!.kind, why } });
    under(line, () => {
      stage.begins?.(phases[phase]!, why, runOf(phases[phase]!));
      for (const who of unread.keys()) {
        const told = stage.opening(who);
        if (told) tell(who, told);
      }
    });
  }

  return {
    stage, lines,
    /** The start line, then the first phase begins: one that is new is told what its role says first, of the line it entered with. */
    start(name = 'belfry'): void {
      lines.push(sound.take({ type: 'start', t: 0, stage: name, settings: chosen, cast: [], saving: 'medium', minutes: 60, phases: phases.map(markOf), seed, began: BEGAN, ...stage.scenery() }));
      under(undefined, () => stage.begins?.(phases[0]!, undefined, runOf(phases[0]!)));
    },
    /** The answer is the last its jackling is told of the act: what it had not read yet is read first. An answer of no words is no line. */
    act(who: number, tool: string, args: Record<string, unknown> = {}): string | Promise<string> {
      const secret = stage.tools(who)[tool]?.secret;
      const line = under(undefined, () => add({ type: 'act', who, tool, args, ...secret && { secret } }));
      const answer = ({ told: text }: ActAnswer): string => {
        const heard = read(who);
        if (text) under(line, () => tell(who, text, secret));
        answered.set(line, who);
        return [text, ...heard].join('\n');
      };
      const told = under(line, () => stage.act(who, tool, args, line));
      return 'then' in told ? told.then(answer) : answer(told);
    },
    thinks: (who: number, text: string, of?: number) => under(of, () => add({ type: 'think', who, text })),
    writes: (who: number, text: string, of?: number) => under(of, () => add({ type: 'write', who, text })),
    asks: (who: number, text: string) => under(undefined, () => tell(who, text)),
    /** After a rest: what it had not read, then what it senses. */
    stirs(who: number): string {
      const heard = read(who), senses = stage.senses?.(who) ?? '';
      if (senses || !heard.length) under(undefined, () => tell(who, senses || 'Nothing has changed.'));
      return [...heard, senses].filter(Boolean).join('\n');
    },
    reads: read,
    /** Whoever runs the scene ends the phase: the stage may give its own reason. */
    ends(by: Ending, why: string): void {
      next(under(undefined, () => stage.ends?.(by, why)) || why);
    },
    pass(seconds: number): void {
      const until = now + seconds;
      for (;;) {
        const next = timers.filter(timer => timer.at <= until).sort((a, b) => a.at - b.at || a.order - b.order)[0];
        if (!next) break;
        timers = timers.filter(other => other !== next);
        now = next.at;
        next.what();
      }
      now = until;
    },
    waiting: () => timers.length,
    phase: () => phase,
    random: host.random,
  };
}

export type Engine = ReturnType<typeof engine>;
