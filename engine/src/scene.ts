// A running scene: its jacklings and their chats, their tools, its phases one after another, time,
// and the record, which it owns. It starts no AI and keeps nothing on disk: whoever drives a jackling calls `act`.
// Who is in the world, it learns from the record: a jackling comes in by its enter line and goes by its exit.

import { jacklingLook, nameOf, NO_USAGE, type MindUsage, type About, type Edition, type Ended, type Member } from '@jacklings/scene';
import { problemSaid, problems, said, usual, usualParams, type ActAnswer, type Actor, type Briefing, type Host, type Jackling, type Mind, type Params, type Phase, type Placed,
         type Stage, type StageDefinition, type Telling, type Tool, type Written, given } from '@jacklings/host';
import { timeSaid } from '@jacklings/stage';
import { HOST, JACKLING, STAGE, checking, markOf, phaseOf, phasePlace, type EndedBy, type Ending, type Line, type ThingState } from '@jacklings/record';
import { sum, type Spent } from './mind.ts';
import { drawName } from './namelist.ts';
import { chance, heldTime, realTime, type Time } from './time.ts';

/** Mixed into the seed for the stream names are drawn by. */
const NAMING = 0x6e616d65;

export interface SceneOptions {
  /** Without: as usual (`usualParams`), on no model. */
  params?: Params;
  seed?: number;
  /** Unix ms. Without it: now. */
  began?: number;
  time?: Time;
  id?: string;
  /** The stage file it is recorded with. */
  edition?: Edition;
}

/** What the record does not say of a scene, as far as the scene knows it. */
export type SceneAbout = Omit<About, 'state' | 'title' | 'teaser'>;

export interface Listener {
  /** A jackling once it entered for the first time, a host as it is made. `first`: what the stage told it before it woke, as the record says it; `senses`: what it senses then. Its mind is told both first. */
  woke?(mind: Mind, first: Briefing, senses: string): void;
  told?(mind: Mind, text: string): void;
  ended?(why: string): void;
  line?(line: Line, number: number): void;
  /** Since it last said. */
  used?(who: number, usage: Spent): void;
  /** `before`: the conversation's size until then, if known. */
  compacted?(who: number, before?: number): void;
  /** The stage broke, or one tool of it: the error with its stack. */
  broke?(error: string, at?: { who: number; tool: string }): void;
  changed?(what: 'about' | 'jacklings'): void;
}

/** What a new jackling's mind is told first: what it knows (its system prompt), then all its jackling was told since it entered: its role's words, the phase's, and what it senses. */
export type { Briefing };

type Unplaced<Of> = Of extends unknown ? Omit<Of, 't' | 'of'> : never;
type Happening = Unplaced<Exclude<Line, { type: 'start' }>>;

interface Unread extends Telling { text: string | (() => string); of: number | undefined }

/** A mind and its chat: what it was told and not read yet, and how it acts and rests. A jackling plays an actor of the params, its place among them;
 *  a host is what a setting of the stage gave, outside the world. */
interface Chat {
  mind: Mind;
  is: { jackling: Jackling; actor: number } | { setting: string; name: string };
  /** A jackling: the record has it, it entered once. A host: from its making. */
  entered: boolean;
  /** Takes part now: a jackling in the world, a host always. */
  in: boolean;
  /** What its mind knows: its system prompt. */
  knows: string;
  unread: Unread[];
  stopWaiting: (() => void) | null;
  busy: Promise<unknown>;
  acting: boolean;
  /** The line of the phase whose words it was told last. */
  toldOpening: number | undefined;
  /** The line of the phase it woke in. */
  wokeIn: number | undefined;
  /** It used a tool, or tried to. */
  tried: boolean;
  rests: number;
  resting: boolean;
  /** Inside an act that rests, until it is told something. */
  waiting: boolean;
  restless?: () => void;
}

const REST = 5, LONGEST_REST = 60;
/** All the scene itself says: to its jacklings, and of how it ended. */
const SAYS = {
  hand: 'Ended by hand.',
  last: 'The last jackling is gone.',
  timeUp: (most: number) => `The time was up after ${timeSaid(most)}.`,
  nowhere: 'You are not in this world.',
  notNow: ({ notNow = 'You cannot do that now.', verbs }: Phase) => `${notNow} What you can do: ${verbs.join(', ')}.`,
  ended: 'The world has ended.',
  noTool: (name: string) => `There is no "${name}" here.`,
  broke: 'That did not work.',
  unchanged: 'Nothing has changed.',
};

const ID_LETTERS = '23456789abcdefghjkmnpqrstuvwxyz';
/** Lowercase only (file systems that do not tell cases apart), without look-alikes (0 o, 1 l i). */
export const SCENE_ID = new RegExp(`^[${ID_LETTERS}]{11}$`);

export function sceneId(taken: (id: string) => boolean = () => false): string {
  for (;;) {
    const id = Array.from(crypto.getRandomValues(new Uint32Array(11)), number => ID_LETTERS[number % ID_LETTERS.length]).join('');
    if (!taken(id)) return id;
  }
}


const toldOf = (error: unknown): string => {
  const { message, stack } = error instanceof Error ? error : { message: String(error), stack: undefined };
  return !stack ? message : stack.includes(message) ? stack : `${message}\n${stack}`;
};

/** Seconds to the millisecond, as the record holds them. */
const rounded = (seconds: number): number => Math.round(seconds * 1000) / 1000;

const lined = (...lines: (string | undefined | null | false)[]): string => lines.filter(Boolean).join('\n');

/** A phase going on: the line it is in, the second its own time is up (none without a `most`), and, while it waits for its own line, the seconds it has left. */
interface Going { phase: Phase; line: readonly Phase[]; ends: number; left?: number }

/** As a file would hold it: a stage run directly hands over its own objects, which it may change later. */
const asData = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value)) as Value;

export class Scene {
  readonly id: string;
  readonly definition: StageDefinition;
  readonly stage: Stage;
  readonly params: Params;
  /** All its settings: those given, the others as usual. */
  readonly chosen: Record<string, any>;
  readonly edition: Edition | undefined;
  /** The scene's line, of those switched on, as the start line lists it. */
  readonly phases: Phase[];
  readonly lines: Line[] = [];
  /** Each as it first entered. */
  readonly jacklings: Member[] = [];
  /** By jackling. */
  readonly usage: Record<number, Spent & MindUsage> = {};
  readonly listeners: Listener[] = [];
  ended: Ended | null = null;
  readonly seed: number;
  /** The scene's chance its names are drawn by: a stream of its own, so that names given or drawn change nothing in its world. */
  private readonly naming: () => number;
  readonly began: number;
  private readonly time: Time;
  /** Every jackling of the scene, by its id: those the actors make, then their copies. */
  private readonly chats = new Map<number, Chat>();
  private readonly asked: { [Ask in 'senses' | 'tools' | 'briefing' | 'opening']-?: NonNullable<Stage[Ask]> };
  private readonly sound = checking();
  private readonly answered = new Set<number>();
  /** The line that everything written now is of. */
  private cause: number | undefined;
  private cancelTimeLimit: (() => void) | null = null;
  /** The phases going on, the scene's line first: the last runs, each before it waits for the line of the one after. */
  private readonly going: Going[] = [];
  /** The line from which the phase that runs goes on. */
  private begun: number | undefined;
  private started = false;
  /** The record's length when the stage last heard that all were quiet. */
  private hushedAt = 0;

  constructor(definition: StageDefinition, options: SceneOptions = {}) {
    this.definition = definition;
    this.id = options.id ?? sceneId();
    this.edition = options.edition;
    this.time = options.time ?? realTime();
    const { settings } = definition, params = this.params = options.params ?? usualParams(definition, '');
    const wrong = problems(definition, params);
    if (wrong.length) throw new Error(wrong.map(problemSaid).join(' '));
    this.chosen = { ...usual(settings), ...params.settings };
    this.phases = definition.phases(this.chosen, params.minutes);
    this.seed = options.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.began = options.began ?? Date.now();
    this.naming = chance(this.seed ^ NAMING);
    params.cast.forEach((actor, at) => { for (let made = 0; made < actor.count; made++) this.made(actor, at, actor.names?.[made]); });
    const host: Host = {
      began: this.began,
      minutes: params.minutes,
      write: line => this.written(asData(line)),
      tell: (who, text, how) => this.tell(who, text, how),
      because: line => {
        if (line !== undefined && line >= this.lines.length) throw new Error(`There is no line ${line} to be the cause.`);
        const was = this.cause;
        this.cause = line;
        return () => { this.cause = was; };
      },
      begin: (kind, why) => {
        const found = phasePlace(this.phases, kind);
        if (!found) throw new Error(`The stage begins the phase "${kind}", which is not in this scene's phases.`);
        if (found.of && !this.goes(found.of.kind)) throw new Error(`The stage begins the phase "${kind}", of the line of "${found.of.kind}", which does not go on.`);
        this.byStage(() => this.begin(kind, why));
      },
      end: (kind, why) => {
        if (!phasePlace(this.phases, kind)) throw new Error(`The stage ends the phase "${kind}", which is not in this scene's phases.`);
        if (!this.goes(kind)) return false;
        this.byStage(() => this.endOf(kind, why, 'stage'));
        return true;
      },
      jacklings: [...this.chats.values()].flatMap(chat => ('jackling' in chat.is ? [chat.is.jackling] : [])),
      copy: who => {
        const of = this.chats.get(who)?.is;
        if (!of || !('jackling' in of)) throw new Error(`There is no jackling ${who} to copy.`);
        return this.made(this.params.cast[of.actor]!, of.actor);
      },
      mind: (setting, first, placed) => this.hosted(setting, first, placed),
      random: chance(this.seed),
      now: () => this.now(),
      left: () => this.left(),
      quiet: () => this.quiet(),
      after: (seconds, what) => {
        const of = this.cause;
        return this.time.after(seconds, () => { if (!this.ended) this.unbroken(() => this.under(of, what), undefined); });
      },
    };
    const stage = this.stage = definition.create(this.chosen, host);
    this.asked = {
      senses: who => this.unbroken(() => stage.senses?.(who) ?? '', ''),
      tools: who => this.unbroken(() => stage.tools(who), {}),
      briefing: who => this.unbroken(() => stage.briefing(who), { knows: '', brief: '' }),
      opening: who => this.unbroken(() => stage.opening(who), ''),
    };
  }

  /** A new jackling, not in the world yet: it plays this actor of the params, by the name it gives it, else one drawn for it. */
  private made(actor: Actor, at: number, given?: string): Jackling {
    const taken = [...this.params.cast.flatMap(one => one.names ?? []), ...[...this.chats.values()].flatMap(chat => ('jackling' in chat.is ? [chat.is.jackling.name] : []))];
    const id = this.chats.size + 1, name = given ?? drawName(this.naming, taken), jackling: Jackling = { id, role: actor.role, model: actor.model, prompt: actor.prompt, name };
    this.chatted({ mind: jackling, is: { jackling, actor: at }, entered: false, in: false });
    return jackling;
  }

  private chatted(chat: Pick<Chat, 'mind' | 'is' | 'entered' | 'in'>): Chat {
    const made: Chat = { ...chat, knows: '', unread: [], stopWaiting: null, busy: Promise.resolve(), acting: false, toldOpening: undefined, wokeIn: undefined, tried: false, rests: 0, resting: false, waiting: false };
    this.chats.set(chat.mind.id, made);
    return made;
  }

  /** A host from the `ai` setting of this name: it takes part at once, is briefed, and wakes once the stage is done. */
  private hosted(setting: string, first: Briefing, placed?: Placed): number {
    const of = this.definition.settings[setting];
    if (of?.type !== 'ai') throw new Error(`The stage has no AI setting "${setting}" to make a host of.`);
    const mind = { id: this.chats.size + 1, model: String(this.chosen[setting] ?? '') }, chat = this.chatted({ mind, is: { setting, name: of.title }, entered: true, in: true });
    this.add({ type: 'enter', thing: { what: HOST, id: mind.id, name: of.title, setting, ...placed && { at: placed.at, ...placed.turn !== undefined && { turn: placed.turn } } } });
    this.joined(chat);
    this.briefed(chat, this.cause ?? this.begun ?? 0, first);
    return mind.id;
  }

  get things(): ReadonlyMap<string, ThingState> {
    return this.sound.things;
  }

  /** A cause the stage opened and did not close ends with what it was asked. */
  private unbroken<Told>(ask: () => Told, otherwise: Told): Told {
    const was = this.cause;
    try {
      return ask();
    } catch (error) {
      this.broke(error);
      return otherwise;
    } finally {
      this.cause = was;
    }
  }

  private broke(error: unknown): void {
    const why = `The stage broke: ${said(error)}`;
    if (this.ended) return;
    this.inform(listener => listener.broke?.(toldOf(error)));
    this.end(why, 'broke');
  }

  private under<Told>(line: number | undefined, what: () => Told): Told {
    const was = this.cause;
    this.cause = line;
    try { return what(); } finally { this.cause = was; }
  }

  private now(): number {
    return this.time.now();
  }

  private add(line: Happening): number {
    return this.append({ t: this.now(), ...line, ...this.cause !== undefined && { of: this.cause } } as Line);
  }

  private append(made: Line): number {
    const line = this.sound.take(made), number = this.lines.push(line) - 1;
    this.inform(listener => listener.line?.(line, number));
    this.noted(line, number);
    return number;
  }

  /** What a stage writes that would make the record unsound is refused, and ends its scene. */
  private written(line: Written): number {
    try {
      return this.add(line);
    } catch (error) {
      this.broke(error);
      throw error;
    }
  }

  /** The scene learns from the record who came into the world and who went. */
  private noted(line: Line, number: number): void {
    if ((line.type !== 'enter' && line.type !== 'exit') || line.thing.what !== JACKLING) return;
    const chat = this.chats.get(Number(line.thing.id));
    if (!chat) throw new Error(`There is no jackling ${String(line.thing.id)}.`);
    if (line.type === 'exit') return this.out(chat, number);
    chat.in = true;
    if (chat.entered) return this.back(chat);
    chat.entered = true;
    this.joined(chat);
    this.briefed(chat, number);
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    for (const what of ['about', 'jacklings'] as const) this.inform(listener => listener.changed?.(what));
    const start: Line = { type: 'start', t: 0, stage: this.stageName(), settings: this.chosen, cast: this.params.cast, saving: this.params.saving, minutes: this.params.minutes, phases: this.phases.map(markOf), seed: this.seed, began: this.began, blocks: [], things: [] };
    // A record begins with its start, also that of a stage that breaks at once.
    let broke: { error: unknown } | undefined;
    try {
      this.append({ ...start, ...asData(this.stage.scenery()) });
    } catch (error) {
      broke = { error };
      if (!this.lines.length) this.append(start);
    }
    if (broke) return this.broke(broke.error);
    this.time.after(this.sceneEnds() - this.time.now(), () => { if (!this.ended) this.under(undefined, () => this.timeUp()); });
    this.onFrom(this.phases, 0, undefined, 'stage');
  }

  private chatOf(who: number): Chat | undefined {
    const chat = this.chats.get(who);
    return chat?.entered ? chat : undefined;
  }

  private stageName(): string {
    return this.edition ? nameOf(this.edition.id) : '';
  }

  private inform(what: (listener: Listener) => void): void {
    for (const listener of this.listeners) what(listener);
  }

  /** The second the scene's time is up. */
  private sceneEnds(): number {
    return this.params.minutes * 60;
  }

  /** The time of the phase that runs is up, before the scene's: it ends, and its line goes on. */
  private timing(): void {
    this.cancelTimeLimit?.();
    const running = this.running();
    this.cancelTimeLimit = !running || running.ends >= this.sceneEnds() ? null
      : this.time.after(running.ends - this.time.now(), () => { if (!this.ended) this.under(undefined, () => this.ends('time', SAYS.timeUp(running.phase.most!))); });
  }

  /** The scene's time is up: whatever goes on ends, and the scene ends, as the stage says it came out. */
  private timeUp(): void {
    const why = SAYS.timeUp(this.sceneEnds()), own = this.unbroken(() => this.stage.ends?.('time', why), undefined);
    if (this.ended) return;
    this.going.length = 0;
    this.onFrom([], 0, own || why, 'time');
  }

  private running(): Going | undefined {
    return this.going.at(-1);
  }

  /** The kind of the phase that runs. */
  phase(): string | undefined {
    return this.running()?.phase.kind;
  }

  private goes(kind: string): boolean {
    return this.going.some(going => going.phase.kind === kind);
  }

  /** The phase of this kind begins, fresh, whatever its `starts` says: what goes on in its line ends, and the phase whose line it is waits. */
  private begin(kind: string, why?: string): void {
    const found = phasePlace(this.phases, kind)!;
    const under = found.of ? this.going.findIndex(going => going.phase === found.of) : -1;
    this.wait();
    this.going.length = under + 1;
    this.going.push({ phase: found.phase, line: found.line, ends: this.endOfNew(found.phase) });
    this.goesOn(why, false);
  }

  /** Whether a phase runs as its line reaches it: not one whose `starts` does not hold. */
  private runs(phase: Phase): boolean {
    return !phase.starts || this.unbroken(() => this.under(undefined, () => !!this.stage.starts?.(phase)), false);
  }

  /** The line goes on from its phase at `at`: the first that runs begins. If none does, the line is through: the phase whose line it is goes on with the time it had left; after the scene's, the scene ends, as the stage says it came out. */
  private onFrom(line: readonly Phase[], at: number, why: string | undefined, by: EndedBy): void {
    const next = line.slice(at).find(phase => this.runs(phase));
    if (this.ended) return;
    if (next) {
      this.going.push({ phase: next, line, ends: this.endOfNew(next) });
      return this.goesOn(why, false);
    }
    const parent = this.running();
    if (parent) {
      const left = rounded(parent.left!);
      parent.ends = this.time.now() + left;
      delete parent.left;
      return this.goesOn(why, true);
    }
    const outcome = this.unbroken(() => this.under(undefined, () => this.stage.outcome()), why);
    // Where a person ended its last phase, the scene still went through to its own end.
    if (!this.ended) this.under(undefined, () => this.end(outcome || why || '', by === 'hand' ? 'stage' : by));
  }

  /** When a phase that begins now would have its own time up: never, without a `most`. */
  private endOfNew(phase: Phase): number {
    return this.time.now() + (phase.most ?? Infinity);
  }

  /** The phase that runs waits, with the time it has left. */
  private wait(): void {
    const running = this.running();
    if (running) running.left = Math.max(0, running.ends - this.time.now());
  }

  /** The phase that runs now goes on from a line of its own, fresh or `resumed` after its own line: all are told its words, of that line. */
  private goesOn(why: string | undefined, resumed: boolean): void {
    const { phase, ends } = this.running()!, left = rounded(Math.min(ends, this.sceneEnds()) - this.time.now());
    this.begun = this.add({ type: 'change', thing: STAGE, now: { phase: phase.kind, ...resumed && { left }, ...why !== undefined && { why } } });
    this.timing();
    const run = { going: this.going.map(going => going.phase.kind), resumed, left };
    this.unbroken(() => this.under(this.begun, () => this.stage.begins?.(phase, why, run)), undefined);
    for (const chat of [...this.chats.values()]) {
      if (this.ended) return;
      if (chat.in) this.toldPhase(chat);
    }
    const begun = this.begun;
    this.time.after(0, () => {
      if (this.begun !== begun) return;
      this.emptied(begun);
      this.hushed();
    });
  }

  /** Its words, once to each jackling. */
  private toldPhase(chat: Chat): void {
    if (chat.toldOpening === this.begun) return;
    chat.toldOpening = this.begun;
    const { id } = chat.mind, told = this.asked.opening(id);
    if (told) this.under(this.begun, () => this.tell(id, told));
  }

  /** The stage's rules begin or end a phase. Inside the tool that did it: later, after its answer, unless another phase goes on by then. */
  private byStage(what: () => void): void {
    const begun = this.begun, cause = this.cause, act = cause === undefined ? undefined : this.lines[cause];
    if (act?.type === 'act' && !this.answered.has(cause!)) this.time.after(0, () => { if (!this.ended && this.begun === begun) this.unbroken(() => this.under(cause, what), undefined); });
    else if (!this.ended) what();
  }

  /** Not by the stage's rules: its time is up, a person ended it, nobody is left in it. The stage may give its own reason. */
  private ends(by: Ending, why: string): void {
    const own = this.unbroken(() => this.under(undefined, () => this.stage.ends?.(by, why)), undefined);
    const running = this.running();
    if (!this.ended && running) this.endOf(running.phase.kind, own || why, by);
  }

  /** The phase of this kind ends, with all going on in its line, and its own line goes on. */
  private endOf(kind: string, why: string, by: EndedBy): void {
    const at = this.going.findIndex(going => going.phase.kind === kind);
    if (at < 0) return;
    const { phase, line } = this.going[at]!;
    this.going.length = at;
    this.onFrom(line, line.indexOf(phase) + 1, why, by);
  }

  /** By hand: the phase it is in ends. */
  stop(): void {
    if (!this.ended) this.ends('hand', SAYS.hand);
  }

  /** It is cut off, by a person where nothing else is said: no phase comes after. */
  end(why: string = SAYS.hand, how: EndedBy = 'hand'): void {
    if (this.ended) return;
    if (this.lines.length) this.under(undefined, () => this.add({ type: 'change', thing: STAGE, now: { ended: why } }));
    this.ended = { why, by: how };
    this.time.stop();
    for (const chat of this.chats.values()) chat.stopWaiting?.();
    this.inform(listener => listener.changed?.('about'));
    this.inform(listener => listener.ended?.(why));
  }

  /** When the time of the phase that runs is up, or the scene's, if that comes first. */
  endsAt(): number | null {
    const running = this.running();
    return running ? rounded(Math.min(running.ends, this.sceneEnds())) : null;
  }

  /** Seconds until the time of the phase that runs is up, or the scene's, if that comes first. */
  left(): number | null {
    const ends = this.endsAt();
    return ends === null ? null : Math.max(0, Math.round(ends - this.time.now()));
  }

  jackling(who: number): Jackling | null {
    const is = this.chatOf(who)?.is;
    return is && 'jackling' in is ? is.jackling : null;
  }

  /** The jacklings in the world now. */
  present(): Jackling[] {
    return this.bodies().flatMap(({ is }) => ('jackling' in is ? [is.jackling] : []));
  }

  /** The chats of the jacklings in the world now. */
  private bodies(): Chat[] {
    return [...this.chats.values()].filter(chat => chat.in && 'jackling' in chat.is);
  }

  tools(who: number): Record<string, Tool> {
    return this.chatOf(who) ? this.asked.tools(who) : {};
  }

  /** A jackling keeps the tools it was given at its start: the phase decides which of their verbs may be done now, and says why not. A host's tools are no verbs of the world. */
  private notNow(chat: Chat, name: string): ActAnswer | undefined {
    const phase = this.running()?.phase;
    return 'jackling' in chat.is && phase?.verbs && !phase.verbs.includes(name) ? { told: SAYS.notNow(phase), refused: true } : undefined;
  }

  act(who: number, tool: string, args: unknown): Promise<string> {
    const chat = this.chatOf(who);
    if (!chat) return Promise.resolve(SAYS.nowhere);
    chat.tried = true;
    const done = chat.busy.then(() => this.doAct(chat, who, tool, args));
    chat.busy = done.catch(() => {});
    return done;
  }

  private async doAct(chat: Chat, who: number, name: string, raw: unknown): Promise<string> {
    if (this.ended) return SAYS.ended;
    if (!chat.in) return SAYS.nowhere;
    const tool = this.tools(who)[name];
    const args = !tool ? SAYS.noTool(name) : given(tool.args, raw);
    if (typeof args === 'string') return args;
    chat.rests = 0;
    chat.resting = false;
    const secret = tool!.secret;
    const act = this.under(undefined, () => this.add({ type: 'act', who, tool: name, args, ...secret && { secret } }));
    chat.acting = true;
    let answer: ActAnswer;
    try {
      answer = this.notNow(chat, name) ?? await this.under(act, () => this.stage.act(who, name, args, act));
    } catch (error) {
      this.inform(listener => listener.broke?.(toldOf(error), { who, tool: name }));
      answer = { told: SAYS.broke };
      // A stage that was stopped answers nothing any more: its scene ends here.
      this.asked.tools(who);
    }
    // A cause the tool opened after it waited and did not close ends here.
    this.cause = undefined;
    if (answer.rests && !answer.refused) await this.restUntilTold(chat);
    chat.acting = false;
    // The answer is the last its jackling is told of the act: what it had not read yet is read first.
    const read = this.read(chat), { told } = answer;
    if (told && !this.ended) this.under(act, () => this.add({ type: 'told', who, text: told, ...secret && { secret }, ...answer.refused && { refused: true } }));
    this.answered.add(act);
    if (!chat.in) this.time.after(0, () => this.emptied(act));
    return lined(told, ...read);
  }

  /** Until it is told something that is not quiet, it is out of the world, the scene ends, or the longest rest is over. */
  private async restUntilTold(chat: Chat): Promise<void> {
    const until = this.time.now() + LONGEST_REST;
    chat.waiting = true;
    this.hushing(chat);
    try {
      while (!this.ended && chat.in && !chat.unread.some(one => !one.quiet)) {
        const left = until - this.time.now();
        if (left <= 0) return;
        await new Promise<void>(resolve => {
          const go = () => {
            cancel();
            chat.stopWaiting = null;
            resolve();
          };
          const cancel = this.time.after(left, go);
          chat.stopWaiting = go;
        });
      }
    } finally {
      chat.waiting = false;
    }
  }

  /** Every jackling in the world is quiet: resting or waiting, told the words of the phase that runs, and nothing since that would wake it. */
  quiet(): boolean {
    const present = this.bodies();
    return present.length > 0 && present.every(chat => (chat.resting || chat.waiting) && chat.toldOpening === this.begun && !chat.unread.some(one => !one.quiet));
  }

  /** A jackling goes quiet: once what it did is through, the stage may hear that all are. */
  private hushing(chat: Chat): void {
    if ('jackling' in chat.is) this.time.after(0, () => this.hushed());
  }

  /** As one more goes quiet: if all are, and someone did something since they last were, the stage hears it, and its phase may end. */
  private hushed(): void {
    if (this.ended || !this.quiet() || !this.lines.slice(this.hushedAt).some(line => line.type === 'act' || line.type === 'change')) return;
    this.hushedAt = this.lines.length;
    this.unbroken(() => this.under(undefined, () => this.stage.quieted?.()), undefined);
  }

  /** What its jackling was told and has not read yet. A text worked out when it is read is a line only now. */
  private read(chat: Chat): string[] {
    const { id } = chat.mind;
    return chat.unread.splice(0).map(({ text, of, secret }) => {
      if (typeof text === 'string') return text;
      const worked = this.unbroken(text, '');
      if (worked) this.under(of, () => this.writeTold(id, worked, secret));
      return worked;
    }).filter(Boolean);
  }

  private writeTold(who: number, text: string, secret?: true): number {
    return this.add({ type: 'told', who, text, ...secret && { secret } });
  }

  private tell(who: number, text: string | (() => string), how: Telling = {}): void {
    const chat = this.chatOf(who);
    if (!chat || this.ended) return;
    const { cause } = this, act = cause === undefined ? undefined : this.lines[cause];
    if (act?.type === 'act' && act.who === who && this.answered.has(cause!)) throw new Error(`Act ${cause} is answered: what jackling ${who} is told now is of another line.`);
    const known = how.about === undefined ? undefined : chat.unread.find(one => one.about === how.about);
    if (known) known.quiet &&= how.quiet;
    else {
      if (typeof text === 'string') this.writeTold(who, text, how.secret);
      chat.unread.push({ ...how, text, of: this.cause });
    }
    if (!how.quiet) chat.stopWaiting?.();
  }

  private own(who: number): boolean {
    return !!this.chatOf(who) && !this.ended;
  }

  /** Whether the scene starts for it still: it woke in the first phase, and used no tool yet. */
  starts(who: number): boolean {
    const chat = this.chatOf(who);
    return !!chat && !chat.tried && chat.wokeIn !== undefined && chat.wokeIn === this.lines.findIndex(line => phaseOf(line) !== undefined);
  }

  /** Its AI cannot play, and `how` that shows: the scene ends. */
  cannotPlay(who: number, ai: string, how: string): void {
    const chat = this.chatOf(who);
    if (chat) this.end(`${'jackling' in chat.is ? chat.is.jackling.name : chat.is.name} (${ai}) could not play. ${how}`, 'unplayable');
  }

  fromMind(who: number, kind: 'think' | 'write', text: string): void {
    if (this.own(who)) this.add({ type: kind, who, text });
  }

  used(who: number, usage: Spent): void {
    if (!this.own(who)) return;
    const was = this.usage[who];
    this.usage[who] = { ...was, ...sum([was ?? NO_USAGE, usage]) };
    this.inform(listener => listener.used?.(who, usage));
  }

  /** Its mind summarised its conversation: after the last line so far, as its usage says. */
  compacted(who: number, before?: number): void {
    if (!this.own(who)) return;
    const was = this.usage[who] ?? NO_USAGE;
    this.usage[who] = { ...was, compacted: [...this.usage[who]?.compacted ?? [], this.lines.length - 1] };
    if (!this.ended) this.unbroken(() => this.under(undefined, () => this.stage.compacted?.(who)), undefined);
    this.inform(listener => listener.compacted?.(who, before));
  }

  /** Its mind ended its turn. Out of the world, it waits until it is back. */
  stopped(who: number): void {
    const chat = this.chatOf(who);
    if (!chat || this.ended) return;
    if (!chat.in) return void (chat.resting = true);
    // Something it has not read yet: its next turn starts at once. Only a turn where nothing happened rests, longer each time.
    if (chat.unread.length) return this.rest(chat, 0);
    this.rest(chat, Math.min(LONGEST_REST, REST * 2 ** chat.rests++));
  }

  private rest(chat: Chat, rest: number): void {
    chat.resting = true;
    this.hushing(chat);
    const tell = () => {
      cancel();
      if (chat.stopWaiting === tell) chat.stopWaiting = null;
      if (this.ended || !chat.in) return;
      chat.resting = false;
      // What ended the rest may be told inside a tool: what it senses then is of no line.
      this.under(undefined, () => this.sensed(chat));
    };
    const cancel = this.time.after(rest, tell);
    chat.stopWaiting = tell;
    chat.restless = () => {
      cancel();
      if (chat.stopWaiting === tell) chat.stopWaiting = null;
      chat.resting = false;
    };
  }

  /** What it was told first, then what is so now: what it was told may be over already. */
  private sensed(chat: Chat): void {
    const { mind } = chat, heard = this.read(chat), senses = this.asked.senses(mind.id);
    if (this.ended) return;
    const sensed = senses || (!heard.length && SAYS.unchanged);
    if (sensed) this.writeTold(mind.id, sensed);
    this.inform(listener => listener.told?.(mind, lined(...heard, senses) || SAYS.unchanged));
  }

  /** It entered for the first time: what it knows and is told first is written before all else, and its mind wakes once the stage is done. */
  private briefed(chat: Chat, line: number, { knows, brief } = this.asked.briefing(chat.mind.id)): void {
    const { id } = chat.mind, opening = this.asked.opening(id);
    chat.knows = knows;
    chat.toldOpening = this.begun;
    this.under(line, () => {
      if (knows) this.writeTold(id, knows);
      if (brief) this.tell(id, brief);
    });
    if (opening) this.under(this.begun, () => this.tell(id, opening));
    this.time.after(0, () => this.wake(chat, line));
  }

  /** Its mind is told first all it was told since it entered, and what it senses. */
  private wake(chat: Chat, line: number): void {
    if (this.ended) return;
    const { id } = chat.mind, senses = chat.in ? this.asked.senses(id) : '';
    if (this.ended) return;
    if (senses) this.under(line, () => this.writeTold(id, senses));
    const first = { knows: chat.knows, brief: lined(...this.read(chat)) };
    if (!first.brief && !senses) return this.broke(new Error(`The stage told jackling ${id} nothing.`));
    chat.wokeIn = this.begun;
    this.inform(listener => listener.woke?.(chat.mind, first, senses));
  }

  /** It came back, with its memory: one that waits for something is told what it missed. */
  private back(chat: Chat): void {
    chat.rests = 0;
    this.toldPhase(chat);
    if (chat.resting) this.time.after(0, () => { if (chat.resting && chat.in) this.rest(chat, 0); });
  }

  private joined({ mind: { id, model }, is }: Chat): void {
    const name = 'jackling' in is ? is.jackling.name : is.name, look = jacklingLook(name, this.jacklings.map(member => member.look.colour));
    const which = 'jackling' in is ? { actor: is.actor, role: is.jackling.role } : { setting: is.setting };
    this.jacklings.push({ number: id, name, model, look, ...which });
    this.inform(listener => listener.changed?.('jacklings'));
  }

  /** It went out of the world: what it does then reaches nothing. */
  private out(chat: Chat, line: number): void {
    chat.in = false;
    chat.stopWaiting?.();
    this.time.after(0, () => this.emptied(line));
  }

  /** With nobody left in the world of those who were in it, the phase that runs ends: the next one decides who takes part in it. */
  private emptied(line: number): void {
    const chats = [...this.chats.values()].filter(chat => 'jackling' in chat.is);
    if (this.ended || !chats.some(chat => chat.entered) || chats.some(chat => chat.in || chat.acting)) return;
    this.under(line, () => this.ends('empty', SAYS.last));
  }

  about(): SceneAbout {
    return { id: this.id, ...this.edition && { stage: this.edition }, ended: this.ended };
  }
}

/** What the stage tells the first jackling of each actor before it wakes, by actor, in a scene with these params that goes no further than its start. */
export function briefingsOf(definition: StageDefinition, params: Params): Briefing[] {
  const time = heldTime(), scene = new Scene(definition, { params, seed: 1, time }), first: Briefing[] = [];
  let broke: string | undefined;
  const actorOf = (who: number) => {
    const member = scene.jacklings.find(one => one.number === who);
    return member && 'actor' in member ? member.actor : -1;
  };
  scene.listeners.push({ woke: (mind, briefing) => { if (actorOf(mind.id) >= 0) first[actorOf(mind.id)] ??= briefing; }, broke: error => { broke ??= error; } });
  scene.start();
  time.pass(0);
  scene.end('A preview.');
  if (broke) throw new Error(`The stage broke: ${broke}`);
  return first;
}
