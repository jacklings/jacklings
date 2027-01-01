// The player: a scene on its stage, with the controls of a video player around it. This is where
// the parts meet: time goes on here, and each part is told the moment to show.

import { compactionsOf, isLive, type About, type Bundle, type Member, fromItself, gistsOf, posterTake, type Layer } from '@jacklings/scene';
import { NO_LOOKS } from '@jacklings/looks';
import { STAGE, restsAt, thingOf, type Line } from '@jacklings/record';
import { aboveAt, lastDoing, type Above } from './above.ts';
import { Announcements } from './announcements.ts';
import { billed, jacklingsIn, type Billed, type JacklingShown } from './jacklings.ts';
import { Conversation } from './conversation.ts';
import { Drawn, button, clock, el } from './dom.ts';
import { FilmWords, shownNode } from './film-words.ts';
import { FullScreen } from './full-screen.ts';
import { madeWith, presents, whose, type By } from './maker.ts';
import { moved } from './motion.ts';
import { BEGINNING, Opening, type Picture } from './opener.ts';
import { icon } from './icons.ts';
import { Panel } from './info/panel.ts';
import type { InfoShown, More } from './info/shown.ts';
import { cutBy, filmLayers, filmTitle, marksIn, sameFilm, ticksOf, withFilmFirst } from './layers.ts';
import { Legend } from './legend.ts';
import { LiveCamera } from './live-camera.ts';
import { LiveMark } from './live-mark.ts';
import { namesShown } from './names.ts';
import { Notes } from './notes.ts';
import { Pace } from './pace.ts';
import { PhasePath, type PathShown } from './phases.ts';
import { Pinned, pinsAt } from './pinned.ts';
import { Playback, type Going } from './playback.ts';
import { saidAt, wordsIn } from './words.ts';
import { NO_FILM, chapterAt, partsOn, rate, screenOf, screening, shotAt, type Screening } from './screening.ts';
import { Sound } from './sound.ts';
import type { Filming } from './stage/camera.ts';
import { Theatre } from './stage/theatre.ts';
import { staging, weatherAt, type Staged } from './staged.ts';
import { RecordMoments, Timeline, type Moment } from './timeline.ts';

export interface PlayerOptions {
  /** Put in the bar before the player's own: of the class `pill`, or `ctl` for one with only an icon. */
  buttons?: HTMLElement[];
  /** Ends what is recorded of a live scene, where the page can: the bar offers both while it is. Each says whether it did. */
  recording?: { endPhase(): Promise<boolean>; endScene(): Promise<boolean> };
  below?: HTMLElement;
  more?: More;
  onInfo?: (open: boolean) => void;
  /** Playback starts: each time it goes from not playing to playing, never while it keeps playing. */
  onPlay?: () => void;
  /** Playback stops: it was paused, or it is at its end. */
  onStop?: () => void;
}

const EASE = 0.07;
const IDLE = 2500;
const SPEEDS = [1, 2, 4, 10];
const SOUND_KEY = 'jacklings.sound', MUTE = 'mute';
const HOLDS: Record<Moment['kind'], number> = { act: 1, death: 1.5, stage: 1.5, chapter: 0, layer: 0 };
const HOLD_GAP = 4;
const PHONE = '(max-width: 700px)';

/** Whether the sound was left on. */
function soundKept(): boolean {
  try { return localStorage.getItem(SOUND_KEY) !== MUTE; } catch { return true; }
}

/** A picture of the opener. */
function pictureNode(picture: Picture): HTMLElement {
  if (picture.shows === 'presents') return presents();
  if (picture.shows === 'whose') return whose(picture.by);
  return shownNode({ of: { role: 'headline' }, text: picture.text, effect: 'fade' });
}

export class Player {
  private readonly options: PlayerOptions;
  private readonly view: HTMLElement;
  private readonly controls: HTMLElement;
  private readonly bits = {
    live: button('live chip', 'Go to the newest moment'), films: el('select', 'films chip'), directed: button('directed chip'),
    ready: button('ready chip', 'Watch the film from its start', icon('clapperboard'), 'The film is ready. Watch it'),
    play: button('play ctl'), clock: el('span', 'clock'), speed: button('speed ctl text', 'Speed', '1×'), sound: button('sound ctl'),
    help: el('span', 'help'), side: button('side-toggle ctl'), camera: button('camera ctl'), info: button('info-button ctl', 'About this scene (I)', icon('info')), full: button('full ctl'),
  };
  private readonly phases: PhasePath;
  private readonly liveMark: LiveMark;
  private readonly theatre: Theatre;
  private readonly sound = new Sound(soundKept());
  private readonly conversation: Conversation;
  private readonly timeline: Timeline;
  private readonly legend = new Legend(body => this.pick(body));
  private readonly notes: Notes;
  private readonly pinned = new Pinned();
  private readonly announcements = new Announcements();
  private readonly words = new FilmWords();
  private readonly opening = new Opening();
  private readonly opener = { words: el('div', 'words'), skip: button('skip', 'Play the scene now (any key)', 'Skip', icon('skip-forward')) };
  private readonly openerNode = el('div', 'opener', this.opener.words, this.opener.skip);
  private readonly panel: Panel;
  private readonly moments = new RecordMoments();
  private readonly pace = new Pace();
  private readonly liveCamera = new LiveCamera();
  private readonly drawn = new Drawn();
  private readonly closing = new AbortController();
  private readonly fullScreen: FullScreen;
  private readonly made = new Map<string, { key: string; value: unknown }>();
  private layered = 0;

  private bundle: Bundle | null = null;
  private by: By | undefined;
  private playback = new Playback();
  private stage: ReturnType<typeof staging> = staging(NO_LOOKS, []);
  private staged: Staged | null = null;
  private shownGoing: readonly Going[] = [];
  private gists: Record<number, string> = {};
  private chosen: Layer | undefined;
  /** A film that came while something else was watched: offered, until it is chosen. */
  private ready: Layer | undefined;
  private screened: Screening = NO_FILM;
  private wantsFilm = true;
  private screen = 0;
  private shot = -1;
  private cutting = false;
  private heard = 0;
  private goal = 0;
  private now = 0;
  private gliding = false;
  private shown = -2;
  private drawnAt = -Infinity;
  /** The second last sought: up to it the record is passed over, not played. */
  private sought = -Infinity;
  private shownAbove = '';
  private plays = false;
  private live = false;
  private active = true;
  private speed = 1;
  private holding = 0;
  private heldAt = -Infinity;
  private focus: { step: number; goal: number; clicked: boolean } | null = null;
  private following: string | null = null;
  private directing = true;
  private filming = false;
  private idle: ReturnType<typeof setTimeout> | undefined;

  constructor(root: HTMLElement, options: PlayerOptions = {}) {
    this.options = options;
    const b = this.bits, stage = el('div', 'theatre');
    b.live.hidden = b.directed.hidden = b.films.hidden = b.ready.hidden = true;
    b.films.title = 'Which film plays';
    b.live.setAttribute('aria-label', 'Live');
    this.timeline = new Timeline({
      go: t => { if (this.bundle) this.go(t); },
      chapterAt: t => (this.inFilm() ? chapterAt(this.screened, t) : undefined),
      released: () => this.showControls(),
    });
    this.phases = new PhasePath(async () => !!await options.recording?.endPhase());
    this.liveMark = new LiveMark(async () => !!await options.recording?.endScene());
    this.controls = el('div', 'controls', this.timeline.node,
      el('div', 'bar', b.play, b.clock, this.phases.node, el('span', 'grow', b.help),
        ...options.buttons ?? [], this.liveMark.node, b.sound, b.speed, b.side, b.camera, b.info, b.full));
    this.view = el('div', 'view', stage);
    this.conversation = new Conversation(this.view, by => {
      const to = this.bundle && !this.inFilm() ? this.conversation.moved(this.goal, by, this.whole()) : undefined;
      if (to === undefined) return;
      this.showControls();
      this.playing = false;
      this.seek(to);
    });
    this.notes = new Notes(this.view, { moment: t => { this.playing = false; this.seek(t); }, toggled: () => this.redraw() });
    this.panel = new Panel(root, {
      moment: (step, clicked) => this.moment(step, clicked), redraw: () => this.drawInfo(), close: () => { this.info = false; },
    });
    this.openerNode.hidden = true;
    const top = el('div', 'top', this.pinned.node, el('div', 'corner', b.ready, b.films, b.directed, b.live, this.notes.toggle));
    this.view.append(this.legend.node, this.notes.list, this.conversation.side, this.panel.node, this.words.caption, this.words.introduction, this.announcements.node, this.words.over, this.words.card, this.openerNode,
      madeWith(), top, this.controls);
    options.below?.classList.add('below');
    root.classList.add('tk-player');
    root.replaceChildren(this.view, ...options.below ? [options.below] : []);

    this.theatre = new Theatre(stage, this.words.below);
    this.theatre.camera.onUnfollow = () => this.follow(null);
    this.theatre.camera.onUndirect = () => this.direct(false);
    this.theatre.onPick = body => this.pick(body);
    this.theatre.onNote = (text, at) => this.notes.readBig(text, at);
    this.theatre.over = () => [this.pinned.node, b.ready, this.legend.node, this.words.introduction, ...this.announcements.node.querySelectorAll<HTMLElement>('.told > div'), ...this.words.over.querySelectorAll<HTMLElement>('.text')];
    this.theatre.phaseLeft = (kind, seconds) => this.playback.phaseLeft(kind, seconds);
    const covers = new ResizeObserver(() => this.drawBeside());
    for (const box of [this.view, this.conversation.side, this.panel.node]) covers.observe(box);
    const edges = new ResizeObserver(() => {
      this.view.style.setProperty('--top', `${top.offsetHeight}px`);
      this.view.style.setProperty('--controls', `${this.controls.offsetHeight}px`);
    });
    for (const edge of [top, this.controls]) edges.observe(edge);
    this.closing.signal.addEventListener('abort', () => { covers.disconnect(); edges.disconnect(); });
    this.listen();
    this.drawSide();
    this.drawSound();
    this.fullScreen = new FullScreen(this.view, () => this.drawFull(), this.closing.signal);
    this.drawFull();
    this.direct(true);
    let before = performance.now();
    const tick = () => {
      if (this.closing.signal.aborted) return;
      requestAnimationFrame(tick);
      const now = performance.now(), passed = (now - before) / 1000;
      before = now;
      this.tick(passed);
    };
    requestAnimationFrame(tick);
    // Unseen it stands still, and goes on from there.
    document.addEventListener('visibilitychange', () => { before = performance.now(); }, { signal: this.closing.signal });
  }

  get about(): About | null { return this.bundle?.about ?? null; }
  get scene(): Bundle | null { return this.bundle; }
  get film(): Layer | null { return this.chosen ?? null; }
  /** Seconds of the record. */
  get at(): number { return this.goal; }

  /** Plays on from where it is; at its end, from the beginning. */
  play(): void {
    if (!this.bundle || this.playing) return;
    if (this.where() >= this.span() && !this.going()) this.go(0);
    this.playing = true;
    this.live = false;
    this.draw();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = this.live = false;
    this.draw();
  }

  private get playing(): boolean { return this.plays; }
  private set playing(plays: boolean) {
    if (plays === this.plays) return;
    this.plays = plays;
    if (!plays) {
      this.options.onStop?.();
      return;
    }
    this.open();
    this.options.onPlay?.();
  }

  get info(): boolean { return this.panel.open; }
  set info(open: boolean) {
    if (open === this.panel.open) return;
    this.panel.open = open;
    this.drawInfo();
    this.options.onInfo?.(open);
  }

  /** Whether the whole record plays, not the film. */
  get raw(): boolean { return !this.wantsFilm; }
  set raw(raw: boolean) {
    this.wantsFilm = !raw;
    if (!this.going()) this.live = false;
    this.intoFilm();
    this.drawDirected();
    this.shown = -2;
    this.drawMoment();
  }

  /** With `moment` (seconds) it starts there; else a running scene is followed live and a finished one waits at its start.
   *  `by`: who published it, named before it and after its film. */
  load(bundle: Bundle, { moment, play = false, by }: { moment?: number; play?: boolean; by?: By } = {}): void {
    this.active = true;
    this.bundle = bundle;
    this.by = by;
    this.heard = performance.now();
    this.playback = new Playback();
    this.playback.jacklings = bundle.jacklings;
    this.playback.add(bundle.record);
    this.phases.forget();
    this.liveMark.forget();
    this.stage = staging(bundle.looks, bundle.jacklings.map(member => member.number));
    this.staged = null;
    this.gists = gistsOf(bundle.layers);
    this.forget();
    this.panel.clear();
    this.direct(true);
    this.theatre.reset(number => this.playback.member(number).look, number => this.playback.nameOf(number), bundle.looks);
    this.follow(null);
    this.live = moment === undefined && this.going();
    this.plays = false;
    this.now = this.goal = moment === undefined ? (this.live ? this.whole() : 0) : Math.min(moment, this.whole());
    this.gliding = false;
    this.sought = -Infinity;
    this.holding = 0;
    this.heldAt = -Infinity;
    this.focus = null;
    this.shown = -2;
    const sent = this.step();
    this.ready = undefined;
    this.choose(filmLayers(bundle.layers)[0]);
    if (moment !== undefined) this.intoFilm(sent);
    this.put(!moment && !this.live);
    this.playing = this.live || play;
    this.draw();
    this.drawInfo();
  }

  /** More of the running scene: its lines since, and its jacklings as they are now. */
  grow(about: About, lines: Line[], jacklings: Member[]): void {
    if (!this.bundle || about.id !== this.bundle.about.id) return;
    const ended = this.going() && !isLive(about.state), from = this.playback.lines.length;
    this.playback.jacklings = jacklings;
    this.heard = performance.now();
    this.playback.add(lines);
    this.bundle = { ...this.bundle, about, jacklings, record: this.playback.lines };
    // Live, it plays on after the end until it has caught up with it.
    if (this.live && isLive(about.state)) this.playing = true;
    if (ended) this.choose(this.chosen);
    if (lines.length || ended) this.draw();
    const comeAndGone = this.playback.script.slice(from).some(part => part.who !== undefined && (part.did === 'enters' || part.did === 'dies' || part.did === 'exits'));
    if (ended || (this.panel.tab === 'jacklings' && comeAndGone)) this.drawInfo();
  }

  update(changed: { about?: About; layers?: Layer[]; usage?: Bundle['usage'] }): void {
    if (!this.bundle || (changed.about && changed.about.id !== this.bundle.about.id)) return;
    // A page that asks again and again sends the same layers again: only new ones are shown anew.
    const relayered = changed.layers !== undefined && JSON.stringify(changed.layers) !== JSON.stringify(this.bundle.layers);
    const before = filmLayers(this.bundle.layers);
    const reused = changed.usage !== undefined && JSON.stringify(changed.usage) !== JSON.stringify(this.bundle.usage);
    this.bundle = { ...this.bundle, ...changed.about && { about: changed.about }, ...relayered && { layers: changed.layers }, ...reused && { usage: changed.usage } };
    if (reused && !relayered) {
      this.forget();
      this.draw();
    }
    if (relayered) {
      this.gists = gistsOf(this.bundle.layers);
      this.forget();
      this.refilm(before, filmLayers(this.bundle.layers));
      this.shown = -2;
      this.draw();
    }
    this.drawInfo();
  }

  /** The player goes off screen: it stops playing and taking keys. */
  leave(): void {
    this.active = false;
    this.notes.close();
    this.playing = this.live = false;
  }

  /** Back on screen with the same scene. */
  back(): void {
    this.active = true;
    if (this.going()) this.goLive();
  }

  close(): void {
    this.leave();
    this.closing.abort();
    clearTimeout(this.idle);
    this.sound.close();
    this.theatre.dispose();
  }

  /** Seconds of the record. A film that plays is left for it. */
  seek(t: number): void {
    this.put(t < BEGINNING);
    if (this.inFilm()) { this.wantsFilm = false; this.drawDirected(); }
    this.goal = this.sought = Math.max(0, Math.min(this.whole(), t));
    this.gliding = true;
    this.holding = 0;
    this.heldAt = -Infinity;
    this.liveCamera.off();
    this.sound.hush();
    this.live = false;
    this.focus = null;
    this.draw();
  }

  /** The view as a 16:9 JPEG data URL. */
  snapshot(): string {
    return this.theatre.snapshot();
  }

  /** A 16:9 JPEG data URL of the film's poster take. The player stays there. */
  poster(): string | null {
    const chosen = this.inFilm() ? posterTake(this.screened.shots) : undefined, take = this.screened.shots.find(shot => shot === chosen);
    if (!take) return null;
    this.go((take.start + take.end) / 2);
    return this.theatre.still();
  }

  private forget(): void {
    this.conversation.clear();
    this.moments.clear();
    this.notes.clear();
    this.announcements.clear();
    this.words.clear();
    this.drawn.forget();
    this.made.clear();
    this.layered++;
  }

  private jacklings(): JacklingShown[] {
    return this.keptFor('jacklings', () => jacklingsIn(this.playback.lines, this.playback.jacklings));
  }

  private starring(): Billed[] {
    return this.keptFor('starring', () => billed(this.jacklings(), this.chosen?.shows.film?.credits));
  }

  private keptFor<Made>(what: string, make: () => Made): Made {
    const key = `${this.playback.lines.length} ${this.layered} ${this.chosen?.lens} ${this.chosen?.made.at}`, kept = this.made.get(what);
    if (kept?.key === key) return kept.value as Made;
    const value = make();
    this.made.set(what, { key, value });
    return value;
  }

  /** The films changed: what is watched stays as it is, and one that is new is offered. Only where the player waits at the
   *  beginning, the new one is there at once. */
  private refilm(before: readonly Layer[], films: readonly Layer[]): void {
    const was = this.chosen, at = this.screen, watched = this.inFilm();
    const now = (film: Layer | undefined) => film && films.find(one => sameFilm(one, film));
    const ready = films.find(one => !before.some(film => sameFilm(one, film))) ?? now(this.ready);
    if (ready && this.wantsFilm && !this.playing && this.where() === 0) return this.choose(ready);
    this.ready = ready;
    this.choose(now(was) ?? (ready ? watched ? was : undefined : films[0]));
    if (watched && was && this.chosen && sameFilm(this.chosen, was)) { this.screen = Math.min(at, this.screened.length); this.place(); }
  }

  private watchReady(): void {
    this.wantsFilm = true;
    this.live = false;
    this.choose(this.ready);
    this.go(0);
    this.playing = true;
    this.redraw();
    this.drawInfo();
  }

  private choose(layer: Layer | undefined): void {
    const bundle = this.bundle!;
    this.chosen = layer;
    if (layer === this.ready) this.ready = undefined;
    this.screened = screening(layer?.shows.film, this.playback.lines, this.starring(), withFilmFirst({ ...bundle, jacklings: this.playback.jacklings }, layer));
    this.screen = 0;
    this.shot = -1;
    if (this.inFilm()) this.place();
    this.drawDirected();
  }

  private inFilm(): boolean {
    return this.wantsFilm && this.screened.shots.length > 0 && !this.live && !this.going();
  }

  private intoFilm(step = this.step()): void {
    if (this.inFilm()) this.go(screenOf(this.screened, this.playback.lines, step) ?? 0);
  }

  private place(): void {
    const { index, along } = shotAt(this.screened, this.screen), shot = this.screened.shots[index]!;
    this.goal = this.now = shot.first + (shot.last - shot.first) * (shot.shot === 'take' ? along : 0);
    this.gliding = false;
    if (index !== this.shot) { this.shot = index; this.cutting = true; this.shown = -2; }
  }

  private whole(): number {
    return this.going() ? this.playback.length + (performance.now() - this.heard) / 1000 : this.playback.length;
  }

  /** Its jacklings still play: the record grows. */
  private going(): boolean {
    return !!this.bundle && isLive(this.bundle.about.state);
  }

  private step(seconds = this.goal): number {
    return this.playback.lines.length ? Math.max(this.playback.lineAt(seconds), 0) : -1;
  }

  private span(): number { return this.inFilm() ? this.screened.length : this.whole(); }
  private where(): number { return this.inFilm() ? this.screen : this.goal; }

  /** The phases as the bar shows them, until the scene ends. The only one there is says nothing, unless it counts down or can be ended. */
  private path(at: number): PathShown | undefined {
    const playback = this.playback, phase = playback.phaseAt(at)?.phase;
    if (this.inFilm() || !phase || thingOf(playback.at(at).things, STAGE)?.ended !== undefined) return undefined;
    const endable = this.recorded() && phase.to === playback.lines.length;
    if (!endable && !phase.countdown && !playback.phased) return undefined;
    return { phase, ...phase.countdown && { left: playback.phaseLeft(phase.kind, at) ?? 0 }, coming: playback.comingAfter(at, this.going()), endable };
  }

  /** It is being recorded, and the page can end it. */
  private recorded(): boolean {
    return !!this.options.recording && this.going();
  }

  private ticks(): Moment[] {
    if (!this.inFilm()) return [...this.moments.list, ...this.layerTicks()];
    const { shots, credits } = this.screened;
    return shots.flatMap((shot, at): Moment[] => (shot.shot !== 'card' || (shot.chapter && !shot.start) || (credits.has(at) && !shot.chapter) ? []
      : [{ t: shot.start, kind: shot.chapter ? 'chapter' : 'stage', text: shot.text }]));
  }

  private layerTicks(): Moment[] {
    const { layers, stage } = this.bundle!, playback = this.playback;
    return this.keptFor('ticks', () => ticksOf(marksIn(layers), playback.lines, playback.nameOf)
      .map(({ t, text, jackling }): Moment => ({ t, kind: 'layer', text, ...jackling !== undefined && { colour: playback.member(jackling).look.colour } })));
  }

  private go(t: number): void {
    if (!this.inFilm()) return this.seek(t);
    this.put(t < BEGINNING);
    this.screen = Math.max(0, Math.min(this.screened.length, t));
    this.focus = null;
    this.place();
    this.draw();
  }

  private moment(step: number, clicked = false): void {
    this.playing = false;
    const filmed = this.inFilm() ? screenOf(this.screened, this.playback.lines, step) : undefined;
    if (filmed !== undefined) this.go(filmed);
    else this.seek(this.playback.lines[step]?.t ?? 0);
    this.focus = { step, goal: this.goal, clicked };
    this.markScript(true);
    if (!this.fullScreen.on && matchMedia(PHONE).matches) this.view.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private tick(passed: number): void {
    const filming = this.playing && this.active;
    this.sound.play(filming && !document.hidden);
    this.drawn.changed('sound', String(this.sound.heldBack), () => this.drawSound());
    if (this.filming !== filming) this.theatre.film(this.filming = filming);
    const about = this.bundle?.about;
    this.theatre.pace = 1;
    if (!this.active || !about || document.hidden) return;
    if (this.opening.shows) {
      if (this.playing) this.opening.tick(passed);
      this.drawOpener();
    } else if (this.playing && this.inFilm()) {
      this.screen = Math.min(this.screen + passed * this.speed, this.screened.length);
      this.place();
      const shot = this.screened.shots[this.shot];
      if (shot?.shot === 'take' && shot.last > shot.first) this.theatre.pace = this.speed * rate(shot);
      if (this.screen >= this.screened.length) this.playing = false;
    } else if (this.playing) {
      const pace = this.theatre.pace = this.paced(passed);
      if (this.holding > 0) this.holding -= passed;
      else this.goal = this.held(Math.min(this.goal + passed * pace, this.whole()));
      if (this.goal >= this.whole() && !this.going()) this.playing = this.live = false;
    }
    this.sound.follow(this.opening.cues, this.opening.time);
    if (this.ease(passed) || this.playing || this.going()) this.drawMoment();
  }

  private held(to: number): number {
    if (this.live || this.speed >= 10) return to;
    const found = this.moments.list.find(one => one.t > this.goal && one.t <= to && one.t - this.heldAt >= HOLD_GAP);
    if (!found) return to;
    this.heldAt = found.t;
    this.holding = HOLDS[found.kind] / Math.sqrt(this.speed);
    return found.t;
  }

  private paced(passed: number): number {
    const { pace, behind } = this.pace.at(passed, {
      goal: this.goal, whole: this.whole(), live: this.live, speed: this.speed,
      reading: (after, until) => this.conversation.reading(after, until), flown: () => this.theatre.filmedThrow(),
    });
    const b = this.bits, slowed = !this.live && pace < this.speed - 0.05;
    this.drawn.changed('pace', slowed ? pace.toFixed(1) : '', () => {
      b.speed.textContent = slowed ? `${pace.toFixed(1)}×` : `${this.speed}×`;
      b.speed.classList.toggle('slowed', slowed);
      b.speed.title = slowed ? `Slowed down: to read what is said and thought, or for a throw (${this.speed}× chosen)` : 'Speed';
    });
    const late = this.live && behind > 2 ? Math.round(behind) : 0;
    this.drawn.changed('behind', String(late), () => {
      b.live.textContent = late ? `−${late}s` : '';
      b.live.setAttribute('aria-label', late ? `Live, ${late} seconds behind` : 'Live');
      b.live.title = late ? 'Following a little behind, so there is time to read; click to jump to now' : 'Go to the newest moment';
    });
    return pace;
  }

  private ease(passed: number): boolean {
    const toward = (from: number, to: number, close: number) => {
      const next = to + (from - to) * Math.exp(-passed / EASE);
      return Math.abs(next - to) < close ? to : next;
    };
    let moved = false;
    if (this.gliding || this.now !== this.goal) {
      this.now = this.gliding ? toward(this.now, this.goal, 0.01) : this.goal;
      this.gliding = this.now !== this.goal;
      moved = true;
    }
    moved = this.conversation.ease(this.now, this.whole(), toward) || moved;
    this.panel.ease(toward);
    return moved;
  }

  private draw(): void {
    if (!this.bundle) return;
    this.bits.live.hidden = !this.going();
    this.conversation.grow(this.playback, this.bundle.looks, this.gists, compactionsOf(this.bundle.usage));
    this.moments.grow(this.playback, this.bundle.looks);
    this.notes.grow(this.playback, this.bundle.looks);
    this.drawMoment();
  }

  private redraw(): void {
    this.shown = -2;
    this.draw();
  }

  private drawMoment(): void {
    const bundle = this.bundle;
    if (!bundle) return;
    const b = this.bits, playback = this.playback, at = this.now, filmed = this.inFilm(), step = this.step(at);
    this.drawn.changed('film', String(filmed), () => this.hold(filmed));
    this.theatre.moment = at;
    this.markScript(false, step);
    const moments = this.ticks();
    this.timeline.draw(this.where(), this.span(), moments, `${bundle.about.id} ${this.layered} ${moments.length} ${filmed} ${this.chosen?.lens} ${this.chosen?.made.at}`);
    const time = `${clock(this.where())} / ${clock(Math.max(this.span(), 0.001))}`;
    this.drawn.changed('clock', time, () => { b.clock.textContent = time; });
    this.phases.draw(this.path(at));
    this.liveMark.draw(this.recorded());
    this.drawn.changed('play', String(this.playing), () => {
      b.play.replaceChildren(icon(this.playing ? 'pause' : 'play'));
      b.play.setAttribute('aria-label', this.playing ? 'Pause (space)' : 'Play (space)');
      this.showControls();
    });
    this.drawn.changed('live', String(this.live), () => { b.live.classList.toggle('on', this.live); b.speed.hidden = this.live; });
    const shot = filmed ? this.screened.shots[this.shot] : undefined, moment = playback.at(at);
    const resting = (who: number) => restsAt(playback.lines, step, who);
    const aboves = step >= 0 ? aboveAt(playback, bundle.looks, step, at, resting, shot?.first) : new Map<number, Above>();
    this.theatre.speak(step < 0 ? [] : shot ? wordsIn(shot, playback, bundle.looks, step, this.screen - shot.start) : saidAt(playback, bundle.looks, step, t => at - t));
    const above = JSON.stringify([...aboves, this.following]);
    this.pinned.draw(pinsAt(bundle.looks, moment.things));
    this.theatre.weather = weatherAt(bundle.looks, moment.things, moment.going, at);
    if ((step !== this.shown || above !== this.shownAbove || moment.going !== this.shownGoing) && step >= 0) {
      const staged = this.staged = this.stage(moment.things, moment.going);
      this.shownAbove = above;
      this.shownGoing = moment.going;
      const forward = !this.cutting && this.shown >= 0 && step >= this.shown && step - this.shown < 20 && at >= this.drawnAt;
      const played = forward && this.playing && at > this.sought;
      this.cutting = false;
      const bodies = [...staged.jacklings, ...staged.figures];
      if (this.following !== null && !bodies.some(body => body.key === this.following)) this.following = null;
      const named = namesShown(staged.jacklings, moment.things, staged.jacklings.find(body => body.key === this.following)?.id);
      this.theatre.show({ staged, things: moment.things, going: moment.going, aboves, named }, !forward, played);
      this.legend.draw({ bodies: staged.jacklings, jacklings: this.jacklings(), roles: bundle.stage.roles, lastDoing: lastDoing(playback, step), aboves, named: named.jacklings, following: this.following, held: filmed });
      this.notes.draw(staged, playback.nameOf);
      this.shown = step;
    }
    this.drawnAt = at;
    this.conversation.draw(this.now, this.whole(), this.playing, this.speed, moment.revealed);
    if (step >= 0) this.drawShot(step);
  }

  private drawShot(step: number): void {
    const bundle = this.bundle!, on = this.inFilm(), { shots, credits, introduced, angles } = this.screened;
    const shot = on ? shots[this.shot] : undefined, card = shot?.shot === 'card' ? shot : undefined, take = shot?.shot === 'take' ? shot : undefined;
    const credit = on ? credits.get(this.shot) : undefined, since = shot ? this.screen - shot.start : 0, lasts = shot ? Math.max(shot.end - shot.start, 0.001) : 1;
    if (this.words.draw({ bundle, by: this.by, layer: this.chosen, film: this.chosen?.shows.film, starring: on ? this.starring() : [], shot, at: this.shot, since, credit,
                          met: take ? introduced.get(this.shot) : undefined })) this.drawBeside();
    const told = card || credit ? [] : this.announcements.at(this.playback.lines, bundle.looks, this.now);
    this.announcements.draw(told);
    if (!on) return this.drawLive(step);
    const framed = take ?? (card ? shots.slice(this.shot + 1).find(one => one.shot === 'take') : undefined);
    const bodyOf = (number: number | undefined) => (number === undefined ? undefined : this.staged?.jacklings.find(one => one.id === number && !one.dead)?.key);
    const filmings = (framed?.shot === 'take' ? framed.split ?? [framed] : []).map((framing): Filming => {
      const body = bodyOf(framing.on), second = bodyOf(framing.with);
      return { on: body ?? null, ...body !== undefined && second !== undefined && { with: second }, ...framing.at && { at: framing.at }, close: !!framing.close,
               ...(body !== undefined || !fromItself(framing.view)) && { view: framing.view }, move: framing.move, seconds: framed!.end - framed!.start };
    });
    this.theatre.along(take ? since / lasts : 0);
    const key = `${this.shot} ${filmings.map(one => `${one.on} ${one.with}`).join(' ')}`;
    let cut = false;
    this.drawn.changed('shot', String(this.shot), () => { cut = true; });
    this.drawn.changed('shoot', key, () => {
      if (!filmings.length) return this.theatre.shoot();
      // The parts of a split are filmed from sides apart.
      const angled = filmings.map((filming, i): Filming => (cut ? { ...filming, angle: angles[this.shot]! + i * 2.1, ...take?.whip && { whip: take.whip } } : filming));
      if (angled.length > 1) this.theatre.split(angled);
      else this.theatre.shoot(angled[0]);
    });
    this.theatre.partsOn(partsOn(filmings.length, take ? since : 0, lasts));
  }

  private drawLive(step: number): void {
    const bundle = this.bundle!, staged = this.staged;
    let onAir = false;
    this.drawn.changed('shoot', this.directing && this.following === null ? 'live' : '', () => { this.liveCamera.off(); this.theatre.shoot(); });
    this.drawn.changed('shot', '', () => {});
    if (!this.directing || this.following !== null) return;
    const along = this.liveCamera.along;
    if (along !== undefined) { this.theatre.along(along); onAir = true; }
    if (!staged) return;
    const next = this.liveCamera.next({ playback: this.playback, looks: bundle.looks, number: step, seconds: this.now, bodies: staged.jacklings, things: this.playback.at(this.now).things, playing: this.playing || !onAir });
    if (next) this.theatre.shoot(next);
  }

  private markScript(scroll: boolean, step = this.step(this.now)): void {
    const sent = this.focus && this.focus.goal === this.goal ? this.focus : null;
    this.panel.mark(sent?.step ?? step, scroll, !!sent?.clicked);
  }

  private drawInfo(): void {
    const bundle = this.bundle;
    this.bits.info.classList.toggle('on', this.panel.open);
    const shown: InfoShown | null = bundle && {
      bundle, playback: this.playback, jacklings: this.jacklings(), starring: this.starring(), marks: marksIn(bundle.layers),
      film: this.chosen, filmSeconds: this.screened.length, goal: this.goal, more: this.options.more,
    };
    this.panel.draw(shown);
    this.markScript(true);
  }

  private drawDirected(): void {
    const b = this.bits, on = this.inFilm(), films = this.bundle ? filmLayers(this.bundle.layers) : [], none = !this.chosen || this.going();
    b.ready.hidden = !this.ready || this.going();
    b.directed.hidden = none;
    b.directed.classList.toggle('on', on);
    b.directed.replaceChildren(icon(on ? 'clapperboard' : 'film'), on ? 'Film' : 'Record');
    b.directed.title = on
      ? `The film, cut ${this.chosen ? cutBy(this.chosen) : ''}: ${clock(this.screened.length)} from ${clock(this.playback.length)} of record. Click to watch the whole record (D)`
      : 'The whole record, as it happened. Click to watch the film (D)';
    b.films.hidden = none || films.length < 2;
    b.films.replaceChildren(...films.map((layer, at) => Object.assign(el('option', '', filmTitle(layer, at)), { value: String(at) })));
    b.films.selectedIndex = films.findIndex(layer => layer === this.chosen);
  }

  private drawSound(): void {
    const b = this.bits.sound, { on, heldBack } = this.sound;
    b.replaceChildren(icon(on && !heldBack ? 'volume-2' : 'volume-x'));
    b.title = heldBack ? 'Your browser keeps the sound off until you click: click to hear it' : on ? 'Turn the sound off' : 'Turn the sound on';
    b.setAttribute('aria-label', b.title);
  }

  private drawSide(): void {
    const closed = this.conversation.closed, toggle = this.bits.side;
    toggle.replaceChildren(icon(closed ? 'message-square-off' : 'message-square-text'));
    toggle.title = closed ? 'Show what the jacklings think, say and do' : 'Hide the conversation';
  }

  private drawBeside(): void {
    const view = this.view.getBoundingClientRect();
    const panels = [this.conversation.side, this.panel.node].filter(panel => panel.checkVisibility())
      .map(panel => (view.right - panel.getBoundingClientRect().left) / view.width).filter(part => part > 0 && part < 0.5);
    this.theatre.beside(Math.max(this.words.beside, ...panels));
  }

  private drawFull(): void {
    const full = this.fullScreen.on;
    this.bits.full.hidden = !this.fullScreen.offered;
    this.bits.full.replaceChildren(icon(full ? 'minimize' : 'maximize'));
    this.bits.full.title = full ? 'Leave the full screen (F)' : 'Full screen (F)';
  }

  /** The opener over the stage, while it shows: the picture that shows now, as it moves. */
  private drawOpener(): void {
    const showing = this.opening.showing();
    this.openerNode.hidden = !showing;
    this.drawn.changed('opener', showing ? `${showing.shows} ${showing.shows === 'line' ? showing.text : ''}` : '', () =>
      this.opener.words.replaceChildren(...showing ? [pictureNode(showing)] : []));
    if (showing) moved(this.opener.words.firstElementChild as HTMLElement, showing.since, showing.seconds);
  }

  /** The scene is put at its beginning or elsewhere; where it plays, it plays on from there. */
  private put(atBeginning: boolean): void {
    this.opening.put(atBeginning);
    this.open();
  }

  private open(): void {
    if (this.playing && this.bundle) this.opening.play(this.bundle, this.by);
    this.drawOpener();
  }

  private skipOpener(): void {
    this.opening.skip();
    this.drawOpener();
  }

  private showControls(): void {
    this.view.classList.remove('idle');
    clearTimeout(this.idle);
    this.idle = setTimeout(() => {
      if (this.playing && !this.timeline.dragging && !this.liveMark.asks && !this.controls.matches(':hover')) this.view.classList.add('idle');
    }, IDLE);
  }

  /** The film holds the camera, or gives it back: held, it is offered nowhere, and what a person had it do is over. */
  private hold(held: boolean): void {
    this.view.classList.toggle('film', held);
    this.bits.camera.hidden = this.bits.camera.disabled = held;
    this.bits.help.textContent = held ? 'Space to play' : 'Drag to turn · scroll to zoom · space to play';
    this.legend.hold(held);
    this.theatre.hold(held);
    if (!held) return;
    this.notes.close();
    if (!this.directing) this.direct(true);
    if (this.following !== null) this.follow(null);
  }

  private pick(body: string): void {
    this.follow(body === this.following ? null : body);
  }

  private follow(body: string | null): void {
    this.following = body;
    this.theatre.follow(body);
    this.legend.follow(body);
    if (this.bundle) this.drawMoment();
  }

  private direct(on: boolean): void {
    this.directing = on;
    this.theatre.direct(on);
    this.drawn.forget('shoot');
    if (!on) this.theatre.shoot();
    this.bits.camera.replaceChildren(icon(on ? 'video' : 'video-off'));
    this.bits.camera.title = on ? 'The camera films by itself: drag to take it (C)' : 'Let the camera film by itself (C)';
  }

  private togglePlay(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  private goLive(): void {
    this.live = this.playing = this.gliding = true;
    this.goal = this.whole();
    this.draw();
  }

  private listen(): void {
    const b = this.bits, view = this.view;
    b.play.onclick = () => this.togglePlay();
    b.live.onclick = () => this.goLive();
    b.camera.onclick = () => this.direct(!this.directing);
    b.directed.onclick = () => { this.raw = this.inFilm(); };
    b.ready.onclick = () => this.watchReady();
    b.films.onchange = () => {
      const layer = this.bundle && filmLayers(this.bundle.layers)[Number(b.films.value)];
      if (!layer) return;
      this.wantsFilm = true;
      this.choose(layer);
      this.redraw();
      this.drawInfo();
    };
    b.full.onclick = () => this.fullScreen.toggle();
    this.opener.skip.onclick = () => this.skipOpener();
    this.openerNode.onclick = click => { if (click.target === this.openerNode || this.opener.words.contains(click.target as Node)) this.skipOpener(); };
    b.speed.onclick = () => {
      this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length]!;
      b.speed.textContent = `${this.speed}×`;
    };
    b.sound.onclick = () => {
      if (this.sound.heldBack) return this.sound.release();
      this.sound.on = !this.sound.on;
      try { localStorage.setItem(SOUND_KEY, this.sound.on ? 'on' : MUTE); } catch { /* it is not kept */ }
      this.drawSound();
    };
    b.side.onclick = () => { this.conversation.side.classList.toggle('closed'); this.drawSide(); };
    b.info.onclick = () => {
      this.info = !this.info;
    };
    view.addEventListener('pointermove', () => this.showControls());
    view.addEventListener('pointerdown', () => this.showControls());
    document.addEventListener('keydown', key => {
      if (!this.active || !this.bundle || key.metaKey || key.ctrlKey || key.altKey) return;
      const target = key.target instanceof HTMLElement ? key.target : null;
      if (target?.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
      const step = key.shiftKey ? 30 : 5, pressed = key.key.length === 1 ? key.key.toLowerCase() : key.key;
      this.showControls();
      if (this.liveMark.asks && pressed === 'Escape') {
        this.liveMark.keep();
        return key.preventDefault();
      }
      if (this.liveMark.holds(target)) return;
      if (this.opening.shows && !['f', 'Tab'].includes(pressed)) {
        this.skipOpener();
        return key.preventDefault();
      }
      if (pressed === ' ') {
        // Else a button that has the focus would be pressed too.
        target?.blur();
        this.togglePlay();
      } else if (pressed === 'ArrowLeft') this.go(this.where() - step);
      else if (pressed === 'ArrowRight') this.go(this.where() + step);
      else if (pressed === 'Home') this.go(0);
      else if (pressed === 'End') { if (this.going()) this.goLive(); else this.go(this.span()); }
      else if (pressed === 'f') this.fullScreen.toggle();
      else if (pressed === 'i') b.info.click();
      else if (pressed === 'c') b.camera.click();
      else if (pressed === 'd' && this.screened.shots.length) b.directed.click();
      else if (pressed === 'Escape' && this.notes.readingOne) this.notes.close();
      else if (pressed === 'Escape' && this.info) this.info = false;
      else if (pressed === 'Escape' && this.fullScreen.on) this.fullScreen.leave();
      else return;
      key.preventDefault();
    }, { signal: this.closing.signal });
  }
}
