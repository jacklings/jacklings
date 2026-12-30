// The host end of the wire: what a stage or a lens in the sandbox holds, as the same StageDefinition and
// LensDefinition one run directly is.

import { isShape, type LensDefinition, type LensMade, type Making } from './lens.ts';
import { WRITTEN, type ActAnswer, type Briefing, type Host, type Placed, type Stage, type StageDefinition, type Telling, type Written } from './stage.ts';
import { receiver, said, sender, taken, thrown, type Described, type LensAbout, type WireKind, type Takes, type ToGuest, type ToHost, type Wire } from './wire.ts';

export interface Held { described: Described; stage?: StageDefinition; lens?: LensDefinition }

export interface HostEnd {
  receive: Wire;
  open(wire: Wire): Held;
  /** The guest is gone: all that still waits for it fails with why. */
  stopped(why: Error): void;
}

const kind = <Is>(called: string, is: (value: unknown) => value is Is): WireKind<Is> => ({ called, is });
const parts = (value: unknown): Record<string, unknown> | undefined => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined);
const maybe = <Is>(one: WireKind<Is>): WireKind<Is | undefined> => kind(`${one.called}, or nothing`, (value): value is Is | undefined => value === undefined || one.is(value));

const number = kind('a number', (value): value is number => typeof value === 'number' && Number.isFinite(value));
const text = kind('a text', (value): value is string => typeof value === 'string');
const flag = kind('true or false', (value): value is boolean => typeof value === 'boolean');
const whole = kind('the number of a line or a jackling', (value): value is number => Number.isInteger(value) && (value as number) >= 0);
const yes = kind('true', (value): value is true => value === true);
const read = kind('a text, or { later } for one worked out when it is read', (value): value is string | { later: number } => text.is(value) || number.is(parts(value)?.later));
const answer = kind('an answer ({ told, refused, rests })', (value): value is ActAnswer =>
  !!parts(value) && text.is(parts(value)!.told) && maybe(yes).is(parts(value)!.refused) && maybe(yes).is(parts(value)!.rests));
const telling = kind('how it is told ({ about, quiet, secret })', (value): value is Telling =>
  !!parts(value) && maybe(text).is(parts(value)!.about) && maybe(flag).is(parts(value)!.quiet) && maybe(yes).is(parts(value)!.secret));
/** Only that it is one a stage writes, and says neither when nor of what: whether it is sound, the record's owner checks with the record's rules. */
const written = kind(`a line a stage writes (${WRITTEN.join(', ')}), without "t" and "of"`, (value): value is Written =>
  (WRITTEN as readonly unknown[]).includes(parts(value)?.type) && !('t' in parts(value)!) && !('of' in parts(value)!));
const shape = kind('the shape of an answer', isShape);
const briefing = kind('what a mind knows and is told first ({ knows, brief })', (value): value is Briefing => text.is(parts(value)?.knows) && text.is(parts(value)?.brief));
const placed = kind('where a host stands ({ at, turn })', (value): value is Placed =>
  Array.isArray(parts(value)?.at) && (parts(value)!.at as unknown[]).length === 3 && (parts(value)!.at as unknown[]).every(number.is) && maybe(number).is(parts(value)!.turn));
const made = kind('what a lens made', (value): value is LensMade => !!parts(value));

/** A guest is not trusted: what it sends is checked before the host is asked. */
const TO_HOST: Takes<ToHost> = {
  write: [number, written],
  tell: [number, whole, read, maybe(telling)],
  because: [number, number, maybe(whole)],
  closed: [number, number],
  begin: [number, text, maybe(text)],
  end: [number, text, text],
  copy: [number, whole],
  mind: [number, text, briefing, maybe(placed)],
  random: [number],
  now: [number],
  left: [number],
  quiet: [number],
  after: [number, number, number],
  cancel: [number, number],
  acted: [number, answer],
  failed: [number, text, maybe(text)],
  ask: [number, number, text, shape, maybe(yes)],
  progress: [number, number, maybe(text)],
  made: [number, made],
  broke: [number, text, maybe(text)],
};

/** `authored`: turns the places an error of the guest names into places in its author's files. */
export function hostEnd(authored: (text: string) => string = text => text): HostEnd {
  const broken = (why: string, stack?: string): Error => thrown(authored(why), stack === undefined ? undefined : authored(stack));
  const hosts = new Map<number, Host>(), cancels = new Map<number, () => void>(), scopes = new Map<number, () => void>();
  const later = new Map<number, { answered(answer: ActAnswer): void; failed(why: Error): void }>();
  const makings = new Map<number, Pick<Making, 'ask' | 'progress'> & { made(made: LensMade): void; broke(why: Error): void }>();
  let guest: ReturnType<typeof sender<ToGuest>> = () => { throw new Error('It is not open yet.'); };
  let last = 0;

  const hostOf = (stage: number): Host => {
    const found = hosts.get(stage);
    if (!found) throw new Error(`There is no stage ${stage}.`);
    return found;
  };

  const receive = receiver<ToHost>({
    write: (stage, line) => hostOf(stage).write(line),
    tell: (stage, who, text, how) => hostOf(stage).tell(who, typeof text === 'string' ? text : () => guest('text', text.later), how),
    because(stage, scope, line) { scopes.set(scope, hostOf(stage).because(line)); },
    closed: (_stage, scope) => taken(scopes, scope)?.(),
    begin: (stage, kind, why) => hostOf(stage).begin(kind, why),
    end: (stage, kind, why) => hostOf(stage).end(kind, why),
    copy: (stage, who) => hostOf(stage).copy(who),
    mind: (stage, setting, first, placed) => hostOf(stage).mind(setting, first, placed),
    random: stage => hostOf(stage).random(),
    now: stage => hostOf(stage).now(),
    left: stage => hostOf(stage).left(),
    quiet: stage => hostOf(stage).quiet(),
    after(stage, timer, seconds) {
      cancels.set(timer, hostOf(stage).after(seconds, () => {
        cancels.delete(timer);
        guest('timer', timer);
      }));
    },
    cancel: (_stage, timer) => taken(cancels, timer)?.(),
    acted: (id, answer) => taken(later, id)?.answered(answer),
    failed: (id, why, stack) => taken(later, id)?.failed(broken(why, stack)),
    ask(making, question, prompt, answer, reads) {
      const asking = makings.get(making);
      if (!asking) throw new Error(`Nothing is being made as ${making}.`);
      const told = (tell: () => void) => { try { tell(); } catch (error) { taken(makings, making)?.broke(error as Error); } };
      asking.ask({ prompt, answer, ...reads && { reads } }).then(found => told(() => guest('answered', question, found)), error => told(() => guest('refused', question, said(error))));
    },
    progress: (making, done, doing) => makings.get(making)?.progress(done, doing),
    made: (making, made) => taken(makings, making)?.made(made),
    broke: (making, why, stack) => taken(makings, making)?.broke(broken(why, stack)),
  }, { takes: TO_HOST });

  const create = (chosen: Record<string, any>, host: Host): Stage => {
    const stage = ++last;
    hosts.set(stage, host);
    try { guest('create', stage, chosen, host.began, host.minutes, [...host.jacklings]); } catch (error) { hosts.delete(stage); throw error; }
    return {
      scenery: () => guest('scenery', stage),
      briefing: who => guest('briefing', stage, who),
      opening: who => guest('opening', stage, who),
      senses: who => guest('senses', stage, who) ?? '',
      tools: who => guest('offered', stage, who),
      act(who, tool, args, line) {
        // The answer is waited for before the tool is asked: it may come before the asking is back.
        const id = ++last, answered = new Promise<ActAnswer>((answered, failed) => { later.set(id, { answered, failed }); });
        answered.catch(() => {});
        let answer: ReturnType<typeof guest<'act'>> | undefined;
        try {
          answer = guest('act', stage, id, who, tool, args, line);
        } finally {
          if (!answer || !('later' in answer)) later.delete(id);
        }
        return 'later' in answer ? answered : answer.answer;
      },
      begins: (phase, why, run) => guest('begins', stage, phase, why, run),
      starts: phase => guest('starts', stage, phase),
      ends: (by, why) => guest('ends', stage, by, why),
      quieted: () => guest('quieted', stage),
      compacted: who => guest('compacted', stage, who),
      outcome: () => guest('outcome', stage),
    };
  };

  const lens = (about: LensAbout): LensDefinition => ({
    ...about,
    make: ({ scene, ask, focus, progress }) => new Promise<LensMade>((made, broke) => {
      const making = ++last;
      makings.set(making, { ask, progress, made, broke });
      try { guest('make', making, { scene, ...focus && { focus } }); } catch (error) { makings.delete(making); broke(error); }
    }),
  });

  return {
    receive,
    stopped(why) {
      for (const cancel of cancels.values()) cancel();
      for (const waiting of later.values()) waiting.failed(why);
      for (const making of makings.values()) making.broke(why);
      for (const all of [cancels, later, makings, scopes]) all.clear();
    },
    open(wire) {
      guest = sender<ToGuest>(wire, broken);
      const described = guest('describe');
      return {
        described,
        ...described.stage && { stage: { ...described.stage, looks: chosen => guest('looks', chosen), verbs: chosen => guest('verbs', chosen), phases: (chosen, minutes) => guest('phases', chosen, minutes), create } },
        ...described.lens && { lens: lens(described.lens) },
      };
    },
  };
}
