// The recorder: scenes started and ended on this computer, and what follows a scene's end:
// each lens chosen when it started, on its own, then its film's poster. Quitting ends a scene; what follows is taken up at the next start.

import { existsSync, rmSync } from 'node:fs';
import { aisIn, asker, briefingsOf, Doors, keepAwake, made, nodeOf, populate, sandboxReady, Scene, sceneId, stageShown,
         type Answered, type Ais, type Listener, type Loaded, type NodeSetup, type Npming } from '@jacklings/engine';
import { isCutOff } from '@jacklings/record';
import { nameOf, onReview, REVIEW, reviewed, type LensRun } from '@jacklings/scene';
import { forLens, keptOf, problemSaid, type Finished, type LensDefinition, problems, said, saidWhole, type Problem, usual, usualParams, type Actor, type Briefing, type Minutes, type Params, type Phase, type Role, type Settings as StageSettings,
         type CardText, type Kind, type StageDefinition, type StageText, type VerbAbout } from '@jacklings/host';
import { fileThere, latest, platformAddress, releaseBrings, type Platform } from '@jacklings/pack';
import { homeAt, writeJson, type Home } from './home.ts';
import { installProject, type JackPackChange } from './jackpacks.ts';
import { Library, type FiledAbout, type FiledKept, type Kept } from './library.ts';
import { browserIn, clearPosters, posterOf } from './poster.ts';
import { Scenes } from './scenes.ts';
import { review } from './review.ts';
import { RECORD_TOOLS, recordTools } from '@jacklings/lens';
import { VERSION } from './api.ts';
import type { StartWish } from './start.ts';

/** What this computer has from the platform: `starterSet`, whether the starter set was installed, once; `error`, why the
 * last try to install it or to update what is installed failed, else null. It is tried again later. */
export interface FromPlatform { starterSet: boolean; error: string | null }

/** How often what is installed is updated from the platform, besides at the start and after each scene. */
const UPDATES_MS = 10 * 60_000;

/** What runs now: scenes recording, scenes lenses work on, and projects installing. */
export interface Busy { scenes: number; lenses: number; installs: number }

/** A stage as it describes itself, besides its card, which the library lists. */
export interface StageListed extends Omit<StageText, keyof CardText> {
  id: string; name: string;
  settings: StageSettings;
  minutes: Minutes;
  roles: Record<string, Role>;
  /** With the usual settings and minutes. */
  phases: Phase[];
  verbs: ({ name: string } & Pick<VerbAbout, 'about' | 'on'>)[];
}

const CUT_OFF = 'The recorder was stopped.';
const NOT_RUN = 'It could not be run on this computer.';

/** A lens that ran and made nothing: its words are made()'s, safe to share; what broke here is its cause. */
class Unmade extends Error {
  constructor(cause: unknown) { super(said(cause), { cause }); }
}

/** Why each maker that did not make its layer did not, by maker: a lens, or the review. */
export type Failures = Record<string, string>;

/** Who makes a layer of a scene: a lens of this computer, or the recorder's own review. `open`: its code, held until closed. */
interface Maker { id: string; title: string; open(): Promise<{ lens: LensDefinition; build: string; close(): void }> }

const REVIEWER: Maker = { id: REVIEW, title: review.title, open: async () => ({ lens: review, build: VERSION, close: () => {} }) };

const NO_MODEL = 'Has no model, and no AI on this computer answered.';

/** The settings of a stage that are an AI. */
const aiSettings = (stage: Pick<StageDefinition, 'settings'>): string[] => Object.keys(stage.settings).filter(name => stage.settings[name]!.type === 'ai');

/** Why these params cannot start a scene here: the stage's rules, and an actor or an AI setting without a model. The check and the start both ask this. */
const problemsOf = (stage: Parameters<typeof problems>[0], params: Params): Problem[] => [
  ...problems(stage, params),
  ...params.cast.flatMap((one: Actor, actor) => (one.model ? [] : [{ text: NO_MODEL, actor }])),
  ...aiSettings(stage).flatMap(setting => (params.settings[setting] ? [] : [{ text: `${stage.settings[setting]!.title}: ${NO_MODEL.toLowerCase()}`, setting }])),
];

export class Recorder {
  readonly home: Home;
  readonly library: Library;
  readonly scenes: Scenes;
  readonly ais: Ais;
  readonly node: NodeSetup;
  private readonly doors = new Doors();
  private doorsOpen: Promise<void> | undefined;
  private readonly quitting = new AbortController();
  private readonly afterwards = new Map<string, Promise<Failures>>();
  private readonly browser: string | null;
  private readonly says: (line: string) => void;
  private installs = 0;
  private drawing = Promise.resolve();
  private updating: Promise<void> | null = null;
  private readonly updates: NodeJS.Timeout;
  fromPlatform: FromPlatform;
  /** The makers that follow a scene whose start names none: the review, lenses. None unless asked for. */
  readonly follows: readonly string[];

  private constructor(home: Home, ais: Ais, node: NodeSetup, browser: string | null, after: readonly string[], says: (line: string) => void) {
    this.home = home;
    this.says = says;
    this.follows = after;
    this.ais = ais;
    this.node = node;
    this.browser = browser;
    clearPosters();
    this.library = new Library(home);
    this.scenes = new Scenes(home);
    this.fromPlatform = { starterSet: existsSync(home.starterSet), error: null };
    this.updates = setInterval(() => void this.update(), UPDATES_MS).unref();
  }

  /** `browser`: the Chrome or Edge that draws posters; null: none. `after`: the makers that follow a scene whose start
   *  names none. `says`: takes what went wrong with a scene, a line each. */
  static async open({ home = homeAt(), ais = aisIn(home.ais), node = nodeOf(), browser = browserIn(), after = [], says = console.error }: { home?: Home; ais?: Ais; node?: NodeSetup; browser?: string | null; after?: readonly string[]; says?(line: string): void } = {}): Promise<Recorder> {
    const recorder = new Recorder(home, ais, node, browser, after, says);
    await sandboxReady();
    await recorder.library.open();
    void recorder.update();
    return recorder;
  }

  /** Brings what is installed up to date with the platform, as anyone may ask it: at the first start, the starter set;
   * then each stage and lens installed to its newest version there, as any is installed. Not while a scene runs or
   * lenses work on one: what it uses is not changed under it, and it is done after. One at a time. */
  update(): Promise<void> {
    if (this.updating || this.scenes.going.size || this.scenes.working.size || this.afterwards.size) return this.updating ?? Promise.resolve();
    this.updating = this.updated().finally(() => this.updating = null);
    return this.updating;
  }

  private async updated(): Promise<void> {
    const at = { address: platformAddress() };
    try {
      if (!this.fromPlatform.starterSet) await this.installStarterSet(at);
    } catch (error) {
      this.fromPlatform = { starterSet: false, error: `The stages and lenses Jacklings starts with could not be installed from the platform: ${said(error)} It is tried again later.` };
      return;
    }
    try {
      for (const one of await this.library.all()) {
        if (one.origin !== 'installed') continue;
        const newest = await latest(at, one.kind, one.id);
        if (newest && newest.version > (one.built?.manifest.version ?? 0)) await this.installFrom(at, one.kind, one.id, newest.version);
      }
      this.fromPlatform = { starterSet: true, error: null };
    } catch (error) {
      this.fromPlatform = { starterSet: true, error: `The stages and lenses installed could not be updated from the platform: ${said(error)} Those here stay as they are; it is tried again later.` };
    }
  }

  /** The starter set, each one this computer has none of; once all are, that is kept, and it is never installed again. */
  private async installStarterSet(at: Platform): Promise<void> {
    for (const { shelf, id, version } of await releaseBrings(at)) if (!await this.library.get(id)) await this.installFrom(at, shelf, id, version);
    writeJson(this.home.starterSet, { at: Date.now() });
  }

  private async installFrom(at: Platform, kind: Kind, id: string, version: number): Promise<void> {
    const file = await fileThere(at, kind, id, version);
    if (!file) throw new Error(`${id} v${version} is not on the platform at ${at.address}.`);
    await this.library.install(new Blob([new Uint8Array(file)]), kind);
  }

  /** Ends the scenes that run, and cuts off what is being made: the next start takes it up. Installs are stopped. */
  close(why: string): void {
    this.quitting.abort();
    clearInterval(this.updates);
    for (const scene of this.scenes.going.values()) if (!scene.ended) scene.end(why, 'quit');
    this.doors.close();
    this.library.close();
  }

  busy(): Busy {
    return { scenes: [...this.scenes.going.keys()].filter(id => this.scenes.running(id)).length, lenses: this.scenes.working.size, installs: this.installs };
  }

  /** Installs a project, with a JackPack added to it or taken out (`installProject`), counted while it runs, until the recorder closes. */
  async install(project: string, npming: Npming, change?: JackPackChange): Promise<void> {
    this.installs++;
    try {
      await installProject(project, { ...npming, signal: AbortSignal.any([this.quitting.signal, ...npming.signal ? [npming.signal] : []]) }, change);
    } finally {
      this.installs--;
    }
  }

  /** Every lens here. */
  async lenses(): Promise<FiledAbout[]> {
    return (await this.library.all()).filter((one): one is FiledKept => one.kind === 'lens').map(one => this.library.about(one));
  }

  /** The runs that follow a scene, in the order they run: the review first, where it is asked for or a lens builds on it
   *  and the scene is not reviewed; then the lenses, makers first. One of a lens not here stays, to say so when it runs. */
  private async queueOf(runs: readonly LensRun[], done = false): Promise<LensRun[]> {
    const lenses = await this.library.lenses(), review = runs.find(run => run.lens === REVIEW);
    const ordered = [...lenses.flatMap(lens => runs.filter(run => run.lens === lens.id)), ...runs.filter(run => run.lens !== REVIEW && !lenses.some(lens => lens.id === run.lens))];
    const brings = !done && (!!review || ordered.some(run => onReview(lenses.find(lens => lens.id === run.lens)?.uses ?? [])));
    return [...brings ? [review ?? { lens: REVIEW, model: '' }] : [], ...ordered];
  }

  /** The runs that follow a scene: those its start names, else the makers it names in `after`, else the recorder's, each
   *  on the usual AI. Throws for a lens it names that is not here or does not build. */
  private async runsOf(wish: StartWish): Promise<LensRun[]> {
    if (!wish.lenses) return (wish.after ?? this.follows).map(lens => ({ lens, model: '' }));
    const lenses = await this.library.lenses(), missing = wish.lenses.find(run => run.lens !== REVIEW && !lenses.some(lens => lens.id === run.lens));
    if (missing) throw new Error(`There is no lens "${missing.lens}" that builds here.`);
    return wish.lenses;
  }

  stage(id: string): Promise<StageListed> {
    return this.library.asked(id, held => {
      const stage = held.stage;
      if (!stage) throw new Error('There is no such stage.');
      const settings = stage.settings, all = usual(settings);
      const verbs = Object.entries(stage.verbs(all)).map(([name, verb]) => ({ name, about: verb.about, on: verb.on }));
      return { id, name: nameOf(id), rules: stage.rules, ends: stage.ends, ...stage.wins !== undefined && { wins: stage.wins }, settings, minutes: stage.minutes, roles: stage.roles, phases: stage.phases(all, stage.minutes.usual), verbs };
    });
  }

  /** Whether these params fit the stage: why not, as a start would refuse them; and when they fit, what the first jackling of each entry is told first. */
  async fit(id: string, wish: Partial<Params> = {}): Promise<{ problems: Problem[]; briefings: Briefing[] }> {
    const held = await this.library.loaded(id);
    try {
      if (!held.stage) throw new Error('There is no such stage.');
      const params = await this.paramsOf(held.stage, wish), wrong = problemsOf(held.stage, params);
      return { problems: wrong, briefings: wrong.length ? [] : briefingsOf(held.stage, params) };
    } finally {
      held.close();
    }
  }

  /** What is not given is as usual (`usualParams`); an actor or an AI setting without a model thinks with the usual one. */
  private async paramsOf(stage: Pick<StageDefinition, 'roles' | 'settings' | 'minutes'>, wish: Partial<Params>): Promise<Params> {
    const usualOnes = usualParams(stage, ''), cast = wish.cast ?? usualOnes.cast, settings = { ...wish.settings ?? usualOnes.settings }, ais = aiSettings(stage);
    const model = cast.some(one => !one.model) || ais.some(name => !settings[name]) ? await this.ais.usualModel() ?? '' : '';
    for (const name of ais) settings[name] ||= model;
    return { settings, cast: cast.map(one => ({ ...one, model: one.model || model })), saving: wish.saving ?? usualOnes.saving, minutes: wish.minutes ?? usualOnes.minutes };
  }

  /** The stages that build. */
  async stagesBuilt(): Promise<Kept[]> {
    return (await this.library.all()).filter(one => one.kind === 'stage' && one.built);
  }

  /** Every stage here as the library lists it, and as it describes itself when it builds. */
  async stages(): Promise<(FiledAbout & Partial<StageListed>)[]> {
    const all = (await this.library.all()).filter((one): one is FiledKept => one.kind === 'stage');
    return Promise.all(all.map(async one => ({ ...this.library.about(one), ...one.built && await this.stage(one.id) })));
  }

  private door(scene: Scene): Promise<(place: number) => string> {
    this.doorsOpen ??= this.doors.open();
    return this.doorsOpen.then(() => this.doors.let(scene));
  }

  /** The record tools of a finished scene, served until closed: read-only, worked out when first asked. */
  private async reading(scene: Finished): Promise<{ at: string; close(): void }> {
    let tools: ReturnType<typeof recordTools> | undefined;
    const read = () => tools ??= recordTools(forLens(scene, { id: '', uses: [] }));
    this.doorsOpen ??= this.doors.open();
    await this.doorsOpen;
    const lent = this.doors.lend({ tools: () => RECORD_TOOLS, act: async (_, name, args) => read().act(name, args) });
    return { at: lent.at(0), close: lent.close };
  }

  async start(wish: StartWish, hears?: (scene: Scene) => Listener): Promise<string> {
    const one = await this.library.get(wish.stage);
    if (one?.kind !== 'stage') throw new Error('There is no such stage.');
    const held = await this.library.loaded(one.id);
    try {
      const definition = held.stage!, params = await this.paramsOf(definition, wish);
      const wrong = problemsOf(definition, params);
      if (wrong.length) throw new Error(wrong.map(problemSaid).join(' '));
      const queue = await this.queueOf(await this.runsOf(wish));
      const scene = new Scene(definition, { id: sceneId(id => this.scenes.taken(id)), edition: held.edition, params });
      const address = await this.door(scene);
      this.scenes.keep(scene, stageShown(definition), definition.looks(scene.chosen));
      this.scenes.setWork(scene.id, { queue, kept: [] });
      populate(scene, this.ais, address, this.scenes.hearing(scene.id));
      scene.listeners.push({ ended: () => this.ended(scene, held) });
      if (hears) scene.listeners.push(hears(scene));
      scene.start();
      keepAwake(scene);
      return scene.id;
    } catch (error) {
      held.close();
      throw error;
    }
  }

  private ended(scene: Scene, held: Loaded): void {
    this.afterwards.set(scene.id, this.after(scene).catch((error: unknown): Failures => {
      this.says(`Scene ${scene.id}: what follows it broke: ${said(error)}`);
      return {};
    }).finally(() => {
      this.afterwards.delete(scene.id);
      if (this.scenes.going.get(scene.id) === scene) this.scenes.going.delete(scene.id);
      scene.listeners.length = 0;
      held.close();
      void this.update();
    }));
  }

  /** What was chosen to follow it: nothing where the scene was cut off; a person may run a lens on it later. */
  private async after(scene: Scene): Promise<Failures> {
    if (this.quitting.signal.aborted) return {};
    if (isCutOff(scene.ended?.by)) this.scenes.setWork(scene.id, null);
    this.scenes.setAbout(scene.id, { state: 'lenses' });
    return this.worked(scene.id);
  }

  /** Why each lens that failed did, once all that follows the scene's end is done. */
  finished(id: string): Promise<Failures> {
    return this.afterwards.get(id) ?? Promise.resolve({});
  }

  /** A lens runs on a scene that is over. */
  workedOn(id: string): boolean {
    return !this.live(id) && (this.scenes.going.has(id) || this.scenes.working.has(id));
  }

  live(id: string): boolean {
    return this.scenes.running(id);
  }

  /** `refused`: why it does not start; else `done`: why the lens failed, or null. Only that lens runs, after the review where it builds on it and the scene is not reviewed yet. */
  async run(id: string, run: LensRun): Promise<{ refused: string } | { done: Promise<string | null> }> {
    const lens = await this.library.lens(run.lens);
    if (!lens) return { refused: `There is no lens "${run.lens}".` };
    if (this.live(id)) return { refused: 'The scene is live.' };
    if (this.workedOn(id)) return { refused: 'The scene is being worked on already.' };
    this.scenes.setAbout(id, { state: 'lenses' });
    this.scenes.setWork(id, { queue: await this.queueOf([{ ...run, lens: lens.id }], reviewed(this.scenes.layers(id))), kept: [] });
    return { done: this.worked(id).then(failures => failures[lens.id] ?? null, error => said(error)) };
  }

  /** A layer by hand, of a lens this computer has: it carries that lens's title and build. `shows` null takes it away.
   * Says why not, or null. */
  async setLayer(id: string, name: string, shows: unknown): Promise<string | null> {
    if (shows === null) return this.scenes.dropLayer(id, name), null;
    const lens = await this.library.lens(name);
    return lens ? this.scenes.setLayer(id, { id: lens.id, title: lens.card.title, build: lens.build }, keptOf(lens, shows)) : `There is no lens "${name}".`;
  }

  /** The runs of its work, in turn, each on its AI, or else on the usual one: the review only where the scene is not reviewed yet. */
  private async worked(id: string): Promise<Failures> {
    const failures: Failures = {};
    if (this.scenes.working.has(id)) return failures;
    this.scenes.working.set(id, { lens: '', title: '' });
    try {
      const lenses = new Map((await this.library.lenses()).map(lens => [lens.id, lens]));
      for (let work = this.scenes.work(id); work; work = this.scenes.work(id)) {
        const [asked, ...rest] = work.queue, next = { ...asked!, model: asked!.model || await this.ais.usualModel() || '' }, lens = lenses.get(next.lens);
        if (next.lens === REVIEW) {
          if (!reviewed(this.scenes.layers(id)) && !await this.attempt(id, REVIEWER, next, [], () => {}, failures)) return failures;
        } else if (!lens) {
          failures[next.lens] = `There is no lens "${next.lens}".`;
          this.scenes.setFailed(id, { id: next.lens, title: next.lens }, failures[next.lens]!);
        } else {
          const { queue } = work, kept = [...work.kept];
          const open = async () => {
            const held = await this.library.loaded(lens.id);
            return { lens: held.lens!, build: held.edition.build, close: () => held.close() };
          };
          if (!await this.attempt(id, { id: lens.id, title: lens.card.title, open }, next, work.kept, answer => {
            kept.push(answer);
            this.scenes.setWork(id, { queue, kept });
          }, failures)) return failures;
        }
        this.scenes.setWork(id, { queue: rest, kept: [] });
      }
      await this.poster(id);
      this.scenes.setAbout(id, { state: 'done' });
      return failures;
    } finally {
      this.scenes.working.delete(id);
    }
  }

  /** The maker makes its layer of the scene; what fails is kept as its failure. False where the recorder quits meanwhile. */
  private async attempt(id: string, maker: Maker, run: LensRun, kept: readonly Answered[], answered: (one: Answered) => void, failures: Failures): Promise<boolean> {
    try {
      await this.make(id, maker, run, kept, answered);
    } catch (error) {
      if (this.quitting.signal.aborted) return (failures[maker.id] = CUT_OFF, false);
      failures[maker.id] = error instanceof Unmade ? error.message : NOT_RUN;
      this.scenes.setFailed(id, maker, failures[maker.id]!);
      const whole = `${maker.title}: ${saidWhole(error)}`;
      this.scenes.trouble(id, `${whole}\n`);
      this.says(`Scene ${id}: ${whole}`);
    }
    return true;
  }

  private async make(id: string, maker: Maker, run: LensRun, kept: readonly Answered[], answered: (one: Answered) => void): Promise<void> {
    const { lens, build, close } = await maker.open(), working = { lens: maker.id, title: maker.title, ...run.model && { model: run.model } };
    const scene = this.scenes.bundle(id), tools = await this.reading(scene);
    this.scenes.working.set(id, working);
    try {
      this.scenes.keepLayer(id, await made({
        scene, lens, run, title: maker.title, build, ...run.model && { ask: asker(this.ais, run.model) }, tools: tools.at,
        progress: (done, doing) => this.scenes.working.set(id, { ...working, done, ...doing && { doing } }),
        kept, answered, trouble: text => this.scenes.trouble(id, `${maker.title}: ${text}`), signal: this.quitting.signal,
      }).catch((error: unknown) => { throw new Unmade(error); }));
    } finally {
      tools.close();
      close();
    }
  }

  /** When its film is newer than its cover, the film's poster becomes its cover. One at a time. */
  poster(id: string): Promise<void> {
    return this.drawing = this.drawing.then(() => this.drawPoster(id));
  }

  private async drawPoster(id: string): Promise<void> {
    if (this.quitting.signal.aborted || !this.scenes.posterWanted(id)) return;
    if (!this.browser) return this.says(`Scene ${id}: no poster, as there is no Chrome or Edge.`);
    try {
      const jpeg = await posterOf(this.browser, (await this.scenes.packed(id)).file, this.quitting.signal);
      if (jpeg && this.scenes.posterWanted(id)) this.scenes.setCover(id, jpeg);
    } catch (error) {
      if (!this.quitting.signal.aborted) this.says(`Scene ${id}: no poster: ${said(error)}`);
    }
  }

  /** What quitting left: a scene not ended is ended by it, and the lenses run on every scene that is not done. */
  async takeUp(): Promise<void> {
    for (const id of this.scenes.ids()) await this.takenUp(id).catch(error => this.says(`Scene ${id}: its work could not be taken up: ${said(error)}`));
  }

  private async takenUp(id: string): Promise<void> {
    const about = this.scenes.about(id);
    if (!about || about.state === 'done' || this.scenes.going.has(id) || this.quitting.signal.aborted) return;
    if (about.state !== 'lenses') this.scenes.setAbout(id, { ended: about.ended ?? { why: CUT_OFF, by: 'quit' }, state: 'lenses' });
    await this.worked(id);
  }

  /** With `everything`, also the installed AIs with their logins and keys. Stages and lenses stay. Says why not, or null. */
  forget(everything: boolean): string | null {
    if ([...this.scenes.going.keys()].some(id => this.live(id))) return 'End the scenes that are live first.';
    if (this.scenes.ids().some(id => this.workedOn(id))) return 'A scene is being worked on: let that finish first.';
    for (const id of this.scenes.kepts()) this.scenes.delete(id);
    if (everything) rmSync(this.home.ais, { recursive: true, force: true });
    return null;
  }
}
