// A block stage while its scene runs: its blocks, items, creatures, jacklings and marks, each a piece
// whose handle the rules hold, and all the rules can do with them. Its writer writes what changes as
// lines of the record; its timing runs what the rules set to happen later.

import type { ActAnswer, Host, Jackling as Hosted, Placed, Run, Scenery, Telling, Written } from '@jacklings/host';
import { BLOCK, CREATURE, GROWTH, HOST, ITEM, JACKLING, MARK, STAGE, WAYS, STRUCTURE, hasBody, isDead, isMind, phasePlace, type Id, type Position, type Ref, type Status } from '@jacklings/record';
import { locatedOf, optionOf, type Built, type HostOf, type PhaseOf } from './define.ts';
import { pointed } from './aim.ts';
import { Grid, inDisc } from './grid.ts';
import { comesToRest, rest, stays, wayTo } from './holding.ts';
import { ABILITIES, abilitiesOf, checkedAbility, isAbility, type Abilities, type Ability, type Able } from './abilities.ts';
import { withArticle, type Body, type Cell, type Facts, type Handle, type Happened, type Jackling, type Thing, type Names as NamesOf, type Option,
         type Acted, type Perished, type Place, type Pointed, type Pointing, type Route, type Spot, type Stage, type Step, type Timers } from './sdk.ts';
import { Names } from './names.ts';
import { Needing, barred } from './needs.ts';
import { placesOf, type Places } from './places.ts';
import { settle } from './settling.ts';
import { Timing, type PhaseTimer } from './timers.ts';
import { Writer } from './writer.ts';
import type { Later } from './tools.ts';

const TALL = 2;

/** A phase's `ends` or `starts`. */
type Rule = (stage: Stage) => string | undefined | void;

const same = (one: unknown, other: unknown): boolean => JSON.stringify(recorded(one)) === JSON.stringify(recorded(other));

/** A fact as the record writes it: a handle as `{ thing: <id> }`. */
function recorded(value: unknown): unknown {
  if (value instanceof Piece) return { thing: value.id };
  if (Array.isArray(value)) return value.map(recorded);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, recorded(one)]));
  return value;
}

/** A fact holds data, and handles of things with ids: not a block, a function or a set. */
function checkedFact(name: string, value: unknown): void {
  if (value instanceof Piece) {
    if (value.what === BLOCK) throw new Error(`The fact "${name}" cannot hold a block: a block has no id. Keep where it is instead.`);
    return;
  }
  if (typeof value === 'function' || value instanceof Map || value instanceof Set) throw new Error(`The fact "${name}" holds a ${typeof value === 'function' ? 'function' : value.constructor.name}: a fact holds data and handles only.`);
  if (Array.isArray(value)) value.forEach(one => checkedFact(name, one));
  else if (value && typeof value === 'object') Object.values(value).forEach(one => checkedFact(name, one));
}

/** One run of a phase, from when it begins to when it ends: the verbs each jackling did in it and was not refused, its timers, and the phases of its line whose `starts` held when last asked. */
export interface PhaseRun { phase: PhaseOf; done: Map<Piece, Set<string>>; timers: PhaseTimer[]; held: Set<string> }

const runOf = (phase: PhaseOf): PhaseRun => ({ phase, done: new Map(), timers: [], held: new Set() });

const READS: ProxyHandler<Piece> = {
  get: (piece, name, handle) => (typeof name === 'symbol' || name in piece ? Reflect.get(piece, name, handle)
    : isAbility(name) && hasBody(piece) ? piece.world.ableOf(piece, name) : piece.facts[name]),
};

const compass = (dx: number, dy: number): number => (Math.round(Math.atan2(dx, dy) * 180 / Math.PI) + 360) % 360;

/** What a fact cannot be called: what a handle or the record already means by the name. */
const taken = (piece: Piece, name: string): boolean => name in piece || (STRUCTURE as readonly string[]).includes(name);

/** A thing on the stage. What its rules hold is its handle: the same piece, its facts read on it, and of a body what it can do. */
export interface Piece extends Abilities {}
export class Piece implements Body {
  readonly world: World;
  readonly what: string;
  readonly kind: string;
  readonly def: Thing;
  facts: Facts = {};
  /** Of a body: what it can do as it was made, and what of it was changed since. */
  made: Abilities = ABILITIES;
  changed: { [Name in Ability]?: number } = {};
  at: Place;
  holder: Piece | null = null;
  /** A block's only while it is out of the grid. */
  id: Id;
  /** Compass degrees, once it was turned: until then nobody says which way it faces. */
  turned: number | undefined = undefined;
  tilt = 0;
  hand: Piece | null = null;
  status: Status = 'alive';
  why: string | undefined = undefined;
  readonly tall: number;
  /** Of a jackling: whom it plays, as the scene's params say. */
  hosted: Hosted | undefined = undefined;
  gone = false;
  /** The record has it now. */
  entered = false;
  /** Of a jackling: it was in the world once. */
  joined = false;
  /** Its state as the record last said it. */
  recorded: Record<string, unknown> = {};
  readonly cancels = new Set<() => void>();

  constructor(world: World, what: string, kind: string, def: Thing, at: Place | null, id: Id | undefined, tall = 1) {
    this.world = world;
    this.what = what;
    this.kind = kind;
    this.def = def;
    this.at = at as Place;
    this.id = id as Id;
    this.tall = tall;
    return new Proxy(this, READS);
  }

  get turn(): number {
    return this.turned ?? 0;
  }

  get cell(): Cell {
    return [this.at[0], this.at[1]];
  }

  get alive(): boolean {
    return this.status === 'alive' && !this.gone;
  }

  get name(): string | undefined {
    return this.world.names.ownName(this);
  }

  get names(): NamesOf {
    const { names } = this.world;
    return { of: thing => names.of(this, thing as Piece | Cell), give: (thing, name) => names.give(this, thing as Piece | Cell, name), know: other => names.know(this, other as Piece) };
  }

  get role(): string | undefined {
    return this.hosted?.role;
  }

  get model(): string | undefined {
    return this.hosted?.model;
  }

  get prompt(): string | undefined {
    return this.hosted?.prompt;
  }

  enter(at: Cell): void {
    this.world.enter(this, at);
  }

  copy(): Jackling {
    return this.world.copy(this);
  }

  die(how: string, told: string): void {
    this.world.die(this, how, told);
  }

  leave(why: string): void {
    this.world.leave(this, why);
  }

  set(facts: Facts): void {
    this.world.setFacts(this, facts);
  }

  after(seconds: number, what: () => void): void {
    this.world.timer(this, seconds, what, false);
  }

  every(seconds: number, what: () => void): void {
    this.world.timer(this, seconds, what, true);
  }
}


export class World implements Stage {
  readonly built: Built;
  readonly chosen: Record<string, any>;
  readonly host: Host;
  readonly seed: number;
  readonly grid = new Grid<Piece>();
  readonly names: Names;
  readonly places: Places;
  readonly phases: PhaseOf[];
  readonly stagePiece: Piece;
  /** Items, creatures, marks, hosts with a place, and blocks out of the grid. */
  readonly loose = new Set<Piece>();
  readonly growths = new Grid<Piece>();
  readonly needing = new Needing(this);
  /** Every jackling of the scene, in the world or not: those its actors make, then their copies. */
  private readonly row: Piece[] = [];
  /** Who was placed while the world was built: they enter as the first phase begins. */
  private readonly waiting: [Piece, Cell][] = [];
  acting: Piece | null = null;
  /** Whose view was written in the act going on. */
  readonly viewed = new Set<Piece>();
  /** The runs of the phases going on, as the engine said last: the scene's line first, the one that runs last. */
  private going: PhaseRun[] = [];
  resumed = false;
  /** The phase that runs is over, or waits for one of its line: until another runs, nothing more is asked of it. */
  private phaseOver = false;
  /** Sentences of events that go with the answer of the act going on. */
  readonly saidNow: string[] = [];
  /** Whose answered act is the cause in force: what it is told now cannot be of that act. */
  answered: number | undefined;
  private depth = 0;
  /** What the code of the verb going on moved: each hears of the verb. */
  private moved: Set<Piece> | null = null;
  /** Events and settling going on: what they move is not the verb's doing. */
  private ruling = 0;
  /** What fell since the world was last settled, each with where it came to lie. */
  private readonly fallen = new Map<Piece, Place>();
  /** What went since then for what it lacked. */
  private readonly perished: Perished[] = [];

  constructor(built: Built, chosen: Record<string, any>, host: Host, seed: number) {
    this.built = built;
    this.chosen = chosen;
    this.host = host;
    this.seed = seed;
    this.names = new Names(this);
    this.places = placesOf(locatedOf(built.sight, chosen));
    this.phases = built.phases;
    this.stagePiece = new Piece(this, STAGE.what, STAGE.what, built.stage, null, STAGE.id);
    for (const one of host.jacklings) this.jacklings.push(this.jacklingOf(one));
  }

  readonly jacklings: Jackling[] = [];

  /** One of the scene's jacklings, not in the world yet, with its name. */
  private jacklingOf(hosted: Hosted): Jackling {
    const piece = new Piece(this, JACKLING, JACKLING, this.built.jackling, [0, 0, 0], hosted.id, TALL);
    piece.hosted = hosted;
    piece.made = this.abilities(this.built.abilities, this.built.roles[hosted.role]?.abilities, this.built.sight ? undefined : { sees: 0 });
    piece.gone = true;
    this.names.give(piece, piece, hosted.name);
    this.row.push(piece);
    return piece as unknown as Jackling;
  }

  copy(of: Piece): Jackling {
    return this.jacklingOf(this.host.copy(of.hosted!.id));
  }

  option<Value>(option: Option<Value>): Value {
    return optionOf(option, this.chosen);
  }

  things(): ReadonlyMap<string, { what: string; thing: Thing }> {
    return this.built.things;
  }

  // The record.

  readonly writer = new Writer(this);

  /** As the record knows it now. */
  refOf(piece: Piece): Ref {
    return this.writer.refOf(piece);
  }

  write(line: Written): number | undefined {
    return this.writer.write(line);
  }

  touch(piece: Piece, route?: Route): void {
    this.writer.touch(piece, route);
  }

  scenery(): Scenery {
    return this.writer.scenery();
  }

  /** Its handle is gone, and its timers stop. */
  stops(piece: Piece): void {
    piece.gone = true;
    this.needing.drop(piece);
    for (const cancel of piece.cancels) cancel();
    piece.cancels.clear();
  }

  /** All the stage does when it is asked something, or a timer is due: what changes is written by its end, and then the phase may be over. */
  moment<Answer>(what: () => Answer): Answer {
    this.depth++;
    try {
      return what();
    } finally {
      this.writer.flush();
      if (--this.depth === 0) this.checkEnd();
    }
  }

  /** After a moment: the phase that runs may be over, or one of its line begins, as its `starts` comes to hold. */
  checkEnd(): void {
    const run = this.going.at(-1);
    if (this.writer.starting || !run || this.phaseOver) return;
    const ends = this.holds(run.phase.ends);
    if (ends && !this.phaseOver) return this.end(run.phase.kind, ends);
    for (const next of run.phase.phases ?? []) {
      if (this.phaseOver) return;
      const starts = this.holds(next.starts), held = run.held.has(next.kind);
      if (starts) run.held.add(next.kind);
      else run.held.delete(next.kind);
      if (starts && !held) return this.begin(next.kind, starts);
    }
  }

  /** Why a phase's rule holds, if it does: what it changes is written, and no phase is asked after it. */
  holds(rule: Rule | undefined): string | undefined {
    if (!rule) return undefined;
    this.depth++;
    try {
      return rule(this) || undefined;
    } finally {
      this.writer.flush();
      this.depth--;
    }
  }

  get current(): PhaseOf | undefined {
    return this.going.at(-1)?.phase;
  }

  begin(kind: string, why?: string): void {
    this.handedOver(() => {
      this.host.begin(kind, why);
      return true;
    });
  }

  end(kind: string, why: string): void {
    this.handedOver(() => this.host.end(kind, why));
  }

  /** The engine begins or ends a phase, as `ask` says it will: at once, or after the act going on; until then, the phase that runs is asked nothing more. */
  private handedOver(ask: () => boolean): void {
    const going = this.going;
    if (ask() && this.going === going) this.phaseOver = true;
  }

  answering(answered: number | undefined, what: () => void): void {
    const was = this.answered;
    this.answered = answered;
    try { what(); } finally { this.answered = was; }
  }

  because(line: number | undefined, what: () => void): void {
    this.writer.flush();
    const close = this.writer.starting ? undefined : this.host.because(line);
    try { this.answering(undefined, () => this.moment(what)); } finally { close?.(); }
  }

  // Events.

  /** The thing's event of this name, if it has one: what it says goes with the answer of the act going on. */
  fire(thing: Handle, event: string, happened: Omit<Happened, 'thing'> = {}): string | undefined {
    const piece = thing as Piece;
    return piece.gone && event !== 'leaves' ? undefined : this.fired(piece, event, happened);
  }

  /** Of a piece that may be gone: what it says goes with the answer of the act going on. */
  private fired(piece: Piece, event: string, happened: Omit<Happened, 'thing'>): string | undefined {
    const on = piece.def.on?.[event];
    if (typeof on !== 'function') return undefined;
    const given = this.ruled(() => on(this, { thing: piece, ...this.acting && { by: this.acting as unknown as Jackling }, ...happened }));
    const said = (typeof given === 'object' ? given.told : given) || undefined;
    if (said && this.acting) this.saidNow.push(said);
    return said;
  }

  /** A verb done to it: the thing's event is the deed, and what it says the answer. As a text, the verb cannot be done to it. */
  deed(piece: Piece, verb: string, happened: Omit<Happened, 'thing'>): ActAnswer {
    const on = piece.def.on?.[verb];
    if (typeof on === 'string') return { told: on, refused: true };
    if (typeof on !== 'function') return { told: '' };
    return this.ruled(() => (on(this, { thing: piece, ...happened }) as ActAnswer | void) ?? { told: '' });
  }

  /** Done by an event or by settling: what it moves is not the doing of the verb going on. */
  private ruled<Done>(what: () => Done): Done {
    this.ruling++;
    try { return what(); } finally { this.ruling--; }
  }

  /** The code of a verb runs: then each thing it moved or acted on hears of the verb, with its args, but the one acting and the one it was done to, whose deed follows. */
  does(verb: string, me: Piece, args: Record<string, unknown>, run: () => Acted | Promise<Acted>, target?: Piece): ActAnswer | Promise<Later> {
    const was = this.moved, moved = this.moved = new Set<Piece>();
    let acted: Acted | Promise<Acted>;
    try { acted = run(); } finally { this.moved = was; }
    const heard = ({ on = [], ...answer }: Acted): ActAnswer => {
      for (const piece of new Set([...moved, ...on as Piece[]])) if (piece !== me && piece !== target) this.fire(piece, verb, { args });
      return answer;
    };
    return 'then' in acted ? acted.then(later => () => heard(later)) : heard(acted);
  }

  /** The verb going on moved it. */
  private moves(piece: Piece): void {
    if (!this.ruling) this.moved?.add(piece);
  }

  /** What a verb did, and what its thing's event says follows. */
  followed(answer: ActAnswer, then: ActAnswer): ActAnswer {
    return { ...answer, ...then, told: [answer.told, then.told].filter(Boolean).join(' ') };
  }

  // Abilities. A jackling's are facts of it too, as they are now, so the record has them.

  abilities(...able: (Able | undefined)[]): Abilities {
    return abilitiesOf(option => this.option(option), ...able);
  }

  /** What a body can do now: from higher up it sees as much further, if it sees at all. */
  ableOf(body: Piece, name: Ability): number {
    const able = body.changed[name] ?? body.made[name];
    return name === 'sees' && this.built.sight ? able + Math.max(0, body.at[2]) : able;
  }

  /** What of these facts a body can do is so from now on. → the other facts. */
  private enabled(piece: Piece, facts: Facts): Facts {
    if (!hasBody(piece)) return facts;
    return Object.fromEntries(Object.entries(facts).filter(([name, value]) => {
      if (!isAbility(name)) return true;
      if (value === null || value === undefined) delete piece.changed[name];
      else piece.changed[name] = checkedAbility(name, value);
      return false;
    }));
  }

  private ables(body: Piece): Record<Ability, number> {
    return Object.fromEntries((Object.keys(ABILITIES) as Ability[]).map(name => [name, this.ableOf(body, name)])) as Record<Ability, number>;
  }

  // Facts.

  /** As the record writes them. */
  recorded(facts: Facts): Facts {
    return recorded(facts) as Facts;
  }

  setFacts(piece: Piece, facts: Facts): void {
    const rest = this.enabled(piece, facts);
    this.writeFacts(piece, { ...rest, ...piece.what === JACKLING && this.ables(piece) });
  }

  private writeFacts(piece: Piece, facts: Facts): void {
    const changed: Facts = {};
    for (const [name, value] of Object.entries(facts)) {
      if (taken(piece, name)) throw new Error(`A fact cannot be called "${name}": a ${piece.what === STAGE.what ? 'stage' : piece.what} has a "${name}" of its own.`);
      checkedFact(name, value);
      if (same(piece.facts[name] ?? null, value ?? null)) continue;
      if (value === null || value === undefined) delete piece.facts[name];
      else piece.facts[name] = value;
      changed[name] = value ?? null;
    }
    if (!Object.keys(changed).length || piece.gone) return;
    Object.assign(this.writer.pendingOf(piece).facts, changed);
    this.fire(piece, 'changes', { args: changed });
  }

  set(facts: Facts): void {
    this.setFacts(this.stagePiece, facts);
  }

  fact(name: string): unknown {
    return this.stagePiece.facts[name];
  }

  // Timers.

  readonly timing = new Timing(this);

  timer(owner: Piece, seconds: number, what: () => void, repeat: boolean): () => void {
    return this.timing.timer(owner, seconds, what, repeat);
  }

  after(seconds: number, what: () => void): void {
    this.timer(this.stagePiece, seconds, what, false);
  }

  every(seconds: number, what: () => void): void {
    this.timer(this.stagePiece, seconds, what, true);
  }

  phase(kind: string): Timers {
    const run = this.going.find(one => one.phase.kind === kind);
    if (!run) throw new Error(`The phase "${kind}" does not go on: its timers are set while it goes on, as in its begins.`);
    return this.timing.phase(run, run === this.going.at(-1));
  }

  /** The phase runs now, as the engine says: the phases going on are those it names; the one that runs begins fresh, or goes on after its own line. */
  runs(phase: PhaseOf, why: string | undefined, { going, resumed }: Run): void {
    const ran = this.going.at(-1), was = new Map(this.going.map(one => [one.phase.kind, one]));
    if (ran && why !== undefined && !going.includes(ran.phase.kind)) this.endings.push(why);
    if (ran) this.timing.pause(ran);
    this.going = going.map(kind => (kind === phase.kind && !resumed ? undefined : was.get(kind)) ?? runOf(phasePlace(this.phases, kind)!.phase));
    this.resumed = resumed;
    this.phaseOver = false;
    this.timing.resume(this.going.at(-1)!);
    for (const [piece, cell] of this.waiting.splice(0)) this.enter(piece, cell);
    if (!resumed && phase.everyone) for (const body of this.row) if (body.joined && body.gone) this.enter(body, body.cell);
    this.hostsLeave();
    if (!resumed && phase.host) this.hosting(phase.host);
    if (!resumed) phase.begins?.(this);
  }

  /** The phase ends, not by its own `ends`: it is not checked any more. */
  ending(): void {
    this.phaseOver = true;
  }

  /** It did the verb in the phase going on, and was not refused. */
  did(body: Piece, verb: string): void {
    const done = this.going.at(-1)?.done;
    if (!done) return;
    if (!done.has(body)) done.set(body, new Set());
    done.get(body)!.add(verb);
  }

  hasDone(body: Body, verb: string): boolean {
    return !!this.going.at(-1)?.done.get(body as Piece)?.has(verb);
  }

  get phaseNow(): string | undefined {
    return this.current?.kind;
  }

  get time(): number {
    return this.host.now();
  }

  get left(): number | null {
    return this.host.left();
  }

  get minutes(): number {
    return this.host.minutes;
  }

  get sceneLeft(): number {
    return Math.max(0, this.host.minutes * 60 - this.host.now());
  }

  get quiet(): boolean {
    return this.host.quiet();
  }

  // Blocks.

  /** What the rules hold is a piece. */
  piece(handle: Handle): Piece {
    return handle as Piece;
  }

  get began(): Date {
    return new Date(this.host.began);
  }

  thingOf(thing: Handle | string): Thing | undefined {
    return typeof thing === 'string' ? this.built.things.get(thing)?.thing : (thing as Piece).def;
  }

  private thingNamed(name: string): { what: string; thing: Thing } {
    const found = this.built.things.get(name);
    if (!found) throw new Error(`This stage has no thing called "${name}".`);
    return found;
  }

  block(at: Place): Piece | undefined {
    return this.grid.get(at);
  }

  growth(at: Place): Piece | undefined {
    return this.growths.get(at);
  }

  surface(at: Place): Piece | undefined {
    return this.growth([at[0], at[1], at[2] + 1]) ?? this.grid.get(at);
  }

  place(thing: string, spot: Spot, how?: { turn?: number; tilt?: number } & Facts): Piece;
  place(jackling: Jackling, at: Cell): void;
  place(thing: string | Jackling, spot: Spot, how: { turn?: number; tilt?: number } & Facts = {}): Piece | void {
    if (typeof thing !== 'string') return this.enter(thing as unknown as Piece, [spot[0], spot[1]]);
    const { turn, tilt, ...facts } = how;
    const { what, thing: def } = this.thingNamed(thing);
    const at = this.placeOf(spot);
    const piece = new Piece(this, what, thing, def, null, undefined);
    const was = what === BLOCK ? this.grid.get(at) : undefined;
    piece.turned = turn ?? was?.turned;
    piece.tilt = tilt ?? was?.tilt ?? 0;
    piece.made = this.abilities(def.abilities);
    const own = this.enabled(piece, facts);
    for (const [name, value] of Object.entries(own)) checkedFact(name, value);
    piece.facts = Object.fromEntries(Object.entries({ ...was?.facts, ...own }).filter(([, value]) => value !== undefined && value !== null));
    const lies = what === ITEM ? rest(this, at) : at, lacking = lies && barred(this, lies, piece);
    if (lacking) throw new Error(`${thing} at (${at[0]}, ${at[1]}) needs ${lacking}.`);
    this.needing.add(piece);
    if (was) {
      this.becomes(was, piece);
      this.fire(piece, 'appears');
      return piece;
    }
    if (what === BLOCK) {
      piece.at = at;
      this.grid.set(at, piece);
    } else if (what === GROWTH) {
      const grew = this.growth(at);
      if (grew) this.removed(grew);
      piece.id = this.writer.newId(GROWTH);
      piece.at = at;
      this.growths.set(at, piece);
    } else if (what === CREATURE) {
      piece.id = this.writer.newId(CREATURE);
      piece.at = this.freeNear([at[0], at[1]], piece.tall);
      this.loose.add(piece);
    } else {
      piece.id = this.writer.newId(ITEM);
      if (!lies) return piece;
      piece.at = lies;
      this.loose.add(piece);
    }
    this.writer.entering(piece);
    this.fire(piece, 'appears');
    this.arrived(piece);
    return piece;
  }

  /** A block of another thing where it is: to the record the same block, its angles, facts and names kept; to the rules a new handle, the old one gone. */
  private becomes(was: Piece, piece: Piece): void {
    piece.at = was.at;
    piece.entered = was.entered;
    piece.recorded = was.recorded;
    const pending = this.writer.pass(was, piece);
    for (const name of new Set([...Object.keys(was.facts), ...Object.keys(piece.facts)]))
      if (!same(was.facts[name], piece.facts[name])) pending.facts[name] = piece.facts[name] ?? null;
    this.names.pass(was, piece);
    this.needing.pass(was, piece);
    this.stops(was);
    this.grid.set(piece.at, piece);
    this.writer.touch(piece);
  }

  /** Taken off the stage, wherever it is. */
  private removed(piece: Piece): void {
    if (piece.gone) return;
    if (piece.what === BLOCK && piece.at && this.grid.get(piece.at) === piece) this.grid.remove(piece.at);
    if (piece.what === GROWTH) this.growths.remove(piece.at);
    this.unhold(piece);
    this.loose.delete(piece);
    if (piece.hand) this.removed(piece.hand);
    this.writer.exit(piece);
    this.fire(piece, 'leaves');
  }

  remove(thing: Handle, route?: Route): void {
    const piece = thing as Piece;
    if (hasBody(piece)) throw new Error('A body is not removed: it dies, or leaves.');
    this.moves(piece);
    if (route) this.lost(piece, route);
    else this.removed(piece);
  }

  /** It goes, for what it lost and cannot be without. */
  perish(piece: Piece, lost: string): void {
    this.perished.push({ thing: piece, lost });
    this.remove(piece);
  }

  /** It went out of the world, or out of sight: where its way ended is written, then that it is gone. A block is not written anywhere it is not. */
  private lost(piece: Piece, route: Route): void {
    this.unhold(piece);
    const end = route.path.at(-1);
    if (piece.entered && end && piece.what !== BLOCK) {
      piece.at = end.map(Math.floor) as unknown as Place;
      this.writer.touch(piece, route);
    }
    this.removed(piece);
  }

  /** It comes into the place of what it can be in: a liquid, or a growth. */
  private arrived(piece: Piece): void {
    if (!piece.at) return;
    for (const around of [this.grid.get(piece.at), this.growth(piece.at)]) if (around && around !== piece) this.fire(around, 'entered', { entering: piece });
  }

  /** A block off its place, still the same block, by the id the record has of it if it has one: whatever takes it says where it went. */
  private lift(piece: Piece): Piece {
    this.grid.remove(piece.at);
    piece.at = null as unknown as Place;
    piece.id = piece.recorded.id as Id | undefined ?? this.writer.newId(BLOCK);
    this.loose.add(piece);
    this.writer.touch(piece);
    return piece;
  }

  /** A block comes to fill a place: what filled it, a liquid, is no more, and hears that it came. */
  private lands(piece: Piece, at: Place, route?: Route): void {
    const fromHand = !!piece.holder, found = this.grid.get(at), filled = found !== piece ? found : undefined;
    if (filled) this.removed(filled);
    this.unhold(piece);
    this.loose.delete(piece);
    piece.at = at;
    piece.id = undefined as unknown as Id;
    this.grid.set(at, piece);
    this.writer.touch(piece, route);
    if (fromHand) this.fire(piece, 'appears');
    if (filled) this.fired(filled, 'entered', { entering: piece });
    if (piece.at === at) this.arrived(piece);
  }

  column(cell: Cell): [number, string][] {
    return this.grid.column(cell);
  }

  height(cell: Cell): number {
    return this.grid.height(cell);
  }

  top(cell: Cell): string | undefined {
    return this.grid.top(cell);
  }

  open(at: Place): boolean {
    return this.grid.open(at);
  }

  placeOf(spot: Spot): Place {
    return spot.length === 3 ? spot : [spot[0], spot[1], this.grid.height(spot)];
  }

  standable(spot: Spot): boolean {
    const at = this.placeOf(spot), under = this.grid.thingAt([at[0], at[1], at[2] - 1]);
    return this.grid.open(at) && !this.grid.liquidAt(at) && this.grid.solid([at[0], at[1], at[2] - 1]) && !under!.soft;
  }

  stepTo(body: Body, cell: Cell, up = body.climbs): Step {
    return wayTo(this, body, cell, up);
  }

  levels(cell: Cell, below = Infinity): string {
    const runs: [first: number, last: number, kind: string][] = [];
    for (const [z] of this.column(cell)) {
      if (z >= below) continue;
      const { kind } = this.surface([...cell, z])!;
      const last = runs.at(-1);
      if (last && last[2] === kind && last[1] === z - 1) last[1] = z;
      else runs.push([z, z, kind]);
    }
    const name = (kind: string) => this.called(kind);
    return runs.reverse().map(([first, last, kind]) => (first === last ? `${first + 1} ${name(kind)}` : `${first + 1} to ${last + 1} ${name(kind)}`)).join(', ');
  }

  called(thing: Handle | string): string {
    const name = typeof thing === 'string' ? thing : thing.kind;
    return this.thingOf(name)?.called ?? `${name} block`;
  }

  a(thing: Handle | string): string {
    return withArticle(this.called(thing));
  }

  settle(): void {
    this.ruled(() => settle(this));
  }

  // Items.

  items(spot: Spot): Piece[] {
    const [x, y, z] = this.placeOf(spot);
    return [...this.loose].filter(piece => piece.what === ITEM && piece.at && piece.at[0] === x && piece.at[1] === y && piece.at[2] === z);
  }

  lying(cell: Cell): Piece[] {
    return [...this.loose].filter(piece => piece.what === ITEM && piece.at && piece.at[0] === cell[0] && piece.at[1] === cell[1]).sort((a, b) => a.at[2] - b.at[2]);
  }

  drop(thing: Handle, spot: Spot, route?: Route): Place | null {
    const piece = thing as Piece, from = this.placeOf(spot);
    this.moves(piece);
    if (piece.what === BLOCK) {
      if (piece.at && this.grid.get(piece.at) === piece) this.lift(piece);
      if (!this.grid.open(from) || this.bodyAt(from, { but: piece.holder ?? undefined })) throw new Error(`A block is let go only in a free place, not at (${from.join(', ')}).`);
    }
    const at = piece.what === BLOCK ? comesToRest(this, from, piece.def) : rest(this, from);
    const end = at ?? [from[0], from[1], from[2] - 1];
    const shown: Position = piece.what === BLOCK ? [end[0] + 0.5, end[1] + 0.5, end[2] + 0.5] : [end[0] + 0.5, end[1] + 0.5, end[2]];
    if (route && !same(route.path.at(-1), shown)) route = { ...route, path: [...route.path, shown] };
    if (!at) {
      this.lost(piece, route ?? { path: [] });
      return null;
    }
    if (at[2] < from[2]) this.falls(piece, at);
    if (piece.what === BLOCK) {
      this.lands(piece, at, route);
      return at;
    }
    this.unhold(piece);
    piece.at = at;
    this.loose.add(piece);
    if (piece.entered) this.writer.touch(piece, route);
    else this.writer.entering(piece);
    this.fire(piece, 'appears');
    this.arrived(piece);
    return at;
  }

  stays(thing: Handle | string, at: Place): boolean {
    if (typeof thing !== 'string') return stays(this, at, thing as Piece);
    const { what, thing: def } = this.thingNamed(thing);
    return stays(this, at, { what, def });
  }

  /** It fell, and lies there now. A liquid flows: it does not fall. */
  falls(piece: Piece, to: Place): void {
    if (!piece.def.liquid) this.fallen.set(piece, to);
  }

  /** It lies somewhere else now: it fell. */
  fell(piece: Piece, to: Place): void {
    this.falls(piece, to);
    piece.at = to;
    this.writer.touch(piece);
    this.arrived(piece);
  }

  private unhold(piece: Piece): void {
    if (piece.holder?.hand === piece) piece.holder.hand = null;
    piece.holder = null;
  }

  hold(body: Body, thing: Handle | string, route?: Route): Piece {
    const mine = body as Piece;
    let piece: Piece;
    if (typeof thing === 'string') {
      const { what, thing: def } = this.thingNamed(thing);
      piece = new Piece(this, what, thing, def, null, this.writer.newId(what));
      this.needing.add(piece);
    } else piece = thing as Piece;
    if (piece.what === CREATURE || piece.what === GROWTH) throw new Error(`A ${piece.what} is not held.`);
    if (mine.hand === piece) return piece;
    this.moves(piece);
    if (mine.hand) this.removed(mine.hand);
    if (piece.what === BLOCK && piece.at && this.grid.get(piece.at) === piece) this.lift(piece);
    this.unhold(piece);
    piece.at = null as unknown as Place;
    piece.holder = mine;
    mine.hand = piece;
    this.loose.add(piece);
    if (piece.entered) this.writer.touch(piece, route);
    else this.writer.entering(piece);
    return piece;
  }

  // Bodies.

  bodies(): Piece[] {
    return [...this.row, ...this.loose].filter(piece => hasBody(piece) && !piece.gone && !isDead(piece));
  }

  present(): Jackling[] {
    return this.row.filter(body => !body.gone && !isDead(body)) as unknown as Jackling[];
  }

  /** By jackling, what was explained to it since its mind last summarised its conversation. */
  private explained = new Map<Id, Set<string>>();

  once(me: Body, text: string): boolean {
    const told = this.explained.get(me.id) ?? new Set<string>();
    this.explained.set(me.id, told);
    return told.size < told.add(text).size;
  }

  compacted(who: number): void {
    this.explained.delete(who);
  }

  /** In the world now. */
  bodyOf(who: number): Piece | undefined {
    return this.row.find(found => !found.gone && found.id === who);
  }

  bodyAt(spot: Spot, { tall = 1, but }: { tall?: number; but?: Body } = {}): Piece | undefined {
    const [x, y, z] = this.placeOf(spot);
    return this.bodies().find(body => body !== but && body.at[0] === x && body.at[1] === y && body.at[2] < z + tall && z < body.at[2] + body.tall);
  }

  bodiesIn(cell: Cell): Piece[] {
    return this.bodies().filter(body => body.at[0] === cell[0] && body.at[1] === cell[1]).sort((a, b) => a.at[2] - b.at[2]);
  }

  roomFor(at: Place, tall: number): boolean {
    return this.grid.clear(at[0], at[1], at[2], at[2] + tall - 1) && !this.bodyAt(at, { tall });
  }

  freeNear(cell: Cell, tall: number): Place {
    const roomIn = ([x, y]: Cell) => this.grid.column([x, y]).map(([z]): Place => [x, y, z + 1]).find(at => this.standable(at) && this.roomFor(at, tall));
    for (let far = 0; far < 50; far++) {
      const ring: Cell[] = [];
      for (let dx = -far; dx <= far; dx++)
        for (let dy = -far; dy <= far; dy++)
          if (Math.max(Math.abs(dx), Math.abs(dy)) === far) ring.push([cell[0] + dx, cell[1] + dy]);
      const free = ring.sort((a, b) => Math.abs(a[0] - cell[0]) + Math.abs(a[1] - cell[1]) - Math.abs(b[0] - cell[0]) - Math.abs(b[1] - cell[1]))
        .map(found => roomIn(found)).find(Boolean);
      if (free) return free;
    }
    return this.placeOf(cell);
  }

  /** A jackling enters near the cell, as it is: one that was in before keeps its facts and names. */
  enter(body: Piece, cell: Cell): void {
    if (!body.gone) throw new Error(`Jackling ${body.id} is in the world already.`);
    if (this.writer.starting || !this.current) return void this.waiting.push([body, cell]);
    body.status = 'alive';
    body.why = undefined;
    body.turned = undefined;
    body.at = this.freeNear(cell, body.tall);
    body.gone = false;
    body.joined = true;
    Object.assign(body.facts, this.ables(body));
    if (this.built.tellsNames) for (const other of this.present()) if (other !== body as unknown) {
      this.names.know(body, other as unknown as Piece);
      this.names.know(other as unknown as Piece, body);
    }
    this.writer.entering(body);
    this.fire(body, 'appears');
    this.arrived(body);
  }

  move(body: Body, spot: Spot): void {
    const mine = body as Piece, to = this.placeOf(spot);
    if (same(to, mine.at)) return;
    this.moves(mine);
    mine.at = to;
    this.writer.touch(mine);
    this.arrived(mine);
    if (mine.alive && !mine.gone) this.built.sight?.passes?.(this, mine);
  }

  turn(body: Body, [dx, dy]: readonly [number, number]): void {
    const mine = body as Piece;
    if (!dx && !dy) return;
    mine.turned = compass(dx, dy);
    this.writer.touch(mine);
  }

  die(body: Body, how: string, told: string): void {
    const mine = body as Piece;
    if (!mine.alive || mine.what === HOST) return;
    mine.status = 'dead';
    mine.why = how;
    this.letGo(mine);
    this.writer.touch(mine);
    if (mine.what !== JACKLING) {
      this.writer.flush();
      this.removed(mine);
      return;
    }
    if (this.acting === mine) this.saidNow.push(told);
    else this.tell(mine, told);
    this.out(mine);
  }

  leave(body: Body, why: string): void {
    const mine = body as Piece;
    if (!mine.alive) return;
    if (mine.what === HOST) return;
    if (mine.what !== JACKLING) return this.removed(mine);
    mine.why = why;
    this.letGo(mine);
    this.writer.touch(mine);
    this.out(mine);
  }

  /** A jackling is out of the world: what it became is written, then that it went. */
  private out(body: Piece): void {
    this.writer.flush();
    this.writer.send({ type: 'exit', thing: this.writer.refOf(body) });
    body.entered = false;
    this.stops(body);
    this.fire(body, 'leaves');
  }

  letGo(body: Piece): void {
    const held = body.hand;
    if (held) this.drop(held, body.at);
  }

  // Telling.

  private told(who: number, text: string | (() => string), how: Telling): void {
    if (this.writer.starting) return;
    this.writer.flush();
    const close = this.answered === who ? this.host.because() : undefined;
    try { this.host.tell(who, text, how); } finally { close?.(); }
  }

  readonly endings: string[] = [];

  get about(): string {
    return this.built.about;
  }

  /** By setting, the number of the host it gave. */
  private readonly hostIds = new Map<string, number>();
  /** By number, each host as the phase that has it last says. */
  readonly hosts = new Map<number, HostOf>();

  private hosting(host: HostOf): void {
    const brief = typeof host.brief === 'string' ? host.brief : host.brief(this), was = this.hostIds.get(host.setting);
    if (was !== undefined) {
      this.hosts.set(was, host);
      this.stands(was, host);
      return this.told(was, brief, {});
    }
    this.writer.flush();
    const placed = this.placeOfHost(host), id = this.host.mind(host.setting, { knows: host.knows, brief }, placed);
    this.hostIds.set(host.setting, id);
    this.hosts.set(id, host);
    if (placed) this.writer.stands(this.figureOf(id, host.setting, placed));
  }

  /** The hosts that stand in the world, by number. */
  private readonly figures = new Map<number, Piece>();

  private placeOfHost({ at, faces }: HostOf): Placed | undefined {
    if (!at) return undefined;
    const [x, y, z] = this.freeNear(typeof at === 'function' ? at(this) : at, TALL);
    return { at: [x, y, z], ...faces && { turn: compass(faces[0] - x, faces[1] - y) } };
  }

  private figureOf(id: number, setting: string, { at, turn }: Placed): Piece {
    const figure = new Piece(this, HOST, HOST, {}, at, id, TALL);
    figure.turned = turn;
    figure.facts = { setting };
    this.names.give(figure, figure, this.built.settings[setting]!.title);
    this.figures.set(id, figure);
    this.loose.add(figure);
    return figure;
  }

  /** A host that was there before stands where this phase has it. */
  private stands(id: number, host: HostOf): void {
    const placed = this.placeOfHost(host), was = this.figures.get(id);
    if (was) this.hostLeaves(id, was);
    if (placed) this.writer.entering(this.figureOf(id, host.setting, placed));
  }

  /** Who stands here as the host of a phase that does not go on any more goes. */
  private hostsLeave(): void {
    const stay = this.going.flatMap(({ phase }) => (phase.host ? this.hostIds.get(phase.host.setting) ?? [] : []));
    for (const [id, figure] of this.figures) if (!stay.includes(id)) this.hostLeaves(id, figure);
  }

  private hostLeaves(id: number, figure: Piece): void {
    this.figures.delete(id);
    this.removed(figure);
  }

  /** The number of the host of the phase that runs. */
  get hostNow(): number | undefined {
    const host = this.current?.host;
    return host && this.hostIds.get(host.setting);
  }

  get hostName(): string | undefined {
    const host = this.current?.host;
    return host && this.built.settings[host.setting]?.title;
  }

  tellHost(text: string): void {
    const id = this.hostNow;
    if (id !== undefined) this.told(id, text, {});
  }

  tell(body: Body, text: string, how: { about?: string } = {}): void {
    if (isMind(body.what)) this.told(body.id as number, text, how);
  }

  /** `text`: worked out when it is read. Of several not yet read with the same `about`, it is told the first. */
  tellLater(body: Body, text: () => string, about: string, quiet: boolean): void {
    if (body.what === JACKLING) this.told(body.id as number, text, { about, quiet });
  }

  point(me: Body, where: string, how?: Pointing): Pointed | string {
    return pointed(this, me as Piece, where, how);
  }

  view(me: Body, of?: Cell | 'new'): string {
    this.viewed.add(me as Piece);
    return this.built.sight?.view(this, me, of) ?? '';
  }

  /** What changed in its sight, as the sight says it; `keep`: it is told it now. */
  news(me: Body, keep: boolean): { told: string; startles: boolean } | undefined {
    const seen = this.built.sight?.news(this, me, keep);
    return seen?.told ? seen : undefined;
  }

  sees(body: Body, cell: Cell): boolean {
    return inDisc(cell[0] - body.cell[0], cell[1] - body.cell[1], body.sees);
  }

  said(body: Body, cell: Cell): string {
    return this.places.told(body.cell, cell);
  }

  standing(body: Body): string {
    this.settle();
    return body.alive ? this.where(body) : '';
  }

  where(body: Body): string {
    const [x, y, high] = body.at, below = this.surface([x, y, high - 1]);
    let footing = below ? `on ${this.a(below)}` : 'on nothing';
    if (high) footing += `, ${high} high`;
    const over = this.grid.column(body.cell).find(([z]) => z >= high + body.tall);
    if (over) footing += `, under ${this.a(over[1])}`;
    const place = this.names.of(body as Piece, body.cell);
    return `You are ${this.places.standing(body.cell)}${footing}.${place ? ` This is the place you call "${place}".` : ''}`;
  }

  who(me: Body, body: Body, inside = false): string {
    const name = this.names.of(me as Piece, body as Piece);
    if (name) return name;
    let said = 'Someone';
    if (body.what === HOST) return body.name!;
    if (body.what === CREATURE) said = `A ${this.called(body)}`;
    else if (me.what === JACKLING && body.what === JACKLING) said = this.names.stranger(me as Piece, body as Piece);
    return inside ? said[0]!.toLowerCase() + said.slice(1) : said;
  }

  square(size: number, middle: Cell = [0, 0]): Cell[] {
    const cells: Cell[] = [], from = -Math.floor(size / 2);
    for (let dx = from; dx < from + size; dx++)
      for (let dy = from; dy < from + size; dy++) cells.push([middle[0] + dx, middle[1] + dy]);
    return cells;
  }

  disc(radius: number, middle: Cell = [0, 0]): Cell[] {
    return this.square(radius * 2 + 1, middle).filter(([x, y]) => inDisc(x - middle[0], y - middle[1], radius));
  }

  next(cell: Cell, way: string): Cell {
    const [dx, dy] = (WAYS as Record<string, readonly [number, number]>)[way] ?? [0, 0];
    return [cell[0] + dx, cell[1] + dy];
  }

  random(from?: number, to?: number): number {
    const drawn = this.host.random();
    return from === undefined ? drawn : from + Math.floor(drawn * ((to ?? from + 1) - from));
  }

  effect(what: string, { thing, ...more }: { at?: Position; thing?: Handle; text?: string; over?: number } = {}): void {
    if (!this.built.effects.has(what)) throw new Error(`This stage has no effect called "${what}".`);
    this.writer.write({ type: 'effect', what, ...more, ...thing && { thing: this.writer.refOf(thing as Piece) } });
  }

  mark(at: Place, text: string): Piece {
    const piece = new Piece(this, MARK, MARK, {}, at, this.writer.newId(MARK));
    piece.facts = { text };
    this.loose.add(piece);
    this.writer.entering(piece);
    return piece;
  }

  // What the world does by itself after an act or a timer.

  /** Things come to rest and are seen, and what follows from them is so. */
  settled(but: Piece | null): void {
    this.settle();
    const fallen = [...this.fallen].flatMap(([piece, at]) => (!piece.gone && same(piece.at, at) ? [piece] : []));
    this.fallen.clear();
    if (fallen.length) this.fire(this.stagePiece, 'fell', { fallen });
    const perished = this.perished.splice(0);
    if (perished.length) this.fire(this.stagePiece, 'perished', { perished });
    for (const body of this.bodies()) this.fire(body, 'settles');
    this.fire(this.stagePiece, 'settles');
    this.lookOut(but);
    this.redraw();
  }

  /** Who sees something change is told, once it reads, what it sees then. */
  private lookOut(but: Piece | null): void {
    for (const body of this.present()) {
      const seen = body === but ? undefined : this.news(body, false);
      if (seen) this.tellLater(body, () => this.news(body, true)?.told ?? '', 'sight', !seen.startles);
    }
  }

  /** What follows from the stage's state, not from one moment: what each jackling can do. */
  private redraw(): void {
    for (const body of this.present()) this.writeFacts(body as unknown as Piece, this.ables(body as unknown as Piece));
  }

  saidWith(answer: string): string {
    return [answer, ...this.saidNow.splice(0)].filter(Boolean).join(' ');
  }
}
