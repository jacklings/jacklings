// The stage in three.js: it is handed what is staged at each moment and works out what to draw anew.
// This is where its parts meet, where a frame is made, and what a click is on.

import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import type { JacklingLook } from '@jacklings/scene';
import { NO_LOOKS, effectOf, holds, type Looks, type Show } from '@jacklings/looks';
import { JACKLING, keyOf, thingOf, type Ref, type ThingState } from '@jacklings/record';
import type { Above } from '../above.ts';
import type { NamesShown } from '../names.ts';
import type { Words } from '../words.ts';
import type { Going } from '../playback.ts';
import { along, isPosition, middleOfCell, partOf, type Moved, type Staged, type Standing, type Weather } from '../staged.ts';
import { Bubbles } from './bubbles.ts';
import type { Box } from './placing.ts';
import { BLOCK_SCALE, Blocks, blockMaterial, isPlain } from './blocks.ts';
import { CameraWork, type Filmed, type Filming } from './camera.ts';
import { Clocks } from './clocks.ts';
import { Figures } from './figures.ts';
import { names, signs } from './labels.ts';
import { Passings, falls, link, puff, risingWords, sparkle, splash, type Passing } from './passing.ts';
import { Rig, held, lying, shapeOf } from './rig.ts';
import { COLOURS, SEA, TALL, daylight, laidDown, middleOf, orient, spot } from './space.ts';

/** What is shown at a moment. */
export interface Shown { staged: Staged; things: ReadonlyMap<string, ThingState>; going: readonly Going[]; aboves: Map<number, Above>; named: NamesShown }

interface Flight { moved: Moved; object: THREE.Object3D; material: THREE.Material | null }

const NIGHT = new THREE.Color(0x0b1020), NIGHT_LIGHT = 0.25;
const cellOf = (at: readonly number[]): string => at.map(Math.floor).join(' ');
const CLICK = 5, PICK = 0.15;
const HOVER_GLOW = new THREE.Color('#5a4a20');
/** Pixels between the parts of a split picture. */
const SEAM = 3;

/** One camera of a split picture, in its part of it, with the labels of what it is on. `on`: from black, 0, to all there, 1. */
interface Part { camera: CameraWork; labels: CSS2DRenderer; bubbles: Bubbles; box: HTMLElement; rect: [x: number, y: number, wide: number, high: number]; on: number }

/** Where each part of a split picture is, as parts of the whole: two side by side; three as one tall on the left and two
 *  above each other on the right; four in two rows. */
const LAYOUTS: Record<number, [x: number, y: number, wide: number, high: number][]> = {
  2: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]],
  3: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
  4: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
};

export class Theatre {
  onPick: (key: string) => void = () => {};
  onNote: (text: string, at: DOMRect) => void = () => {};
  /** Seconds the phase of this kind has left at a second of the record, as its clocks show. */
  phaseLeft: (kind: string, seconds: number) => number | undefined = () => undefined;
  /** What lies over the picture, for the bubbles to keep off. */
  over: () => readonly HTMLElement[] = () => [];
  pace = 1;

  readonly camera: CameraWork;
  private readonly filmed: Filmed;
  private parts: Part[] = [];
  private covered = 0;
  private filming = false;
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly labels = new CSS2DRenderer();
  private readonly bubbles: Bubbles;
  private readonly below: HTMLElement;
  private words: readonly Words[] = [];
  private nameOf: (number: number) => string = String;
  private readonly scene = new THREE.Scene();
  private readonly box: HTMLElement;
  private readonly sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: COLOURS.water }));
  private readonly blocks = new Blocks();
  private readonly figures = new Figures(this.scene);
  private readonly items = new THREE.Group();
  private itemRigs: Rig[] = [];
  private drawnGrowths: Staged['growths'] | null = null;
  private drawnItems: Staged['items'] | null = null;
  private readonly signs = signs();
  private readonly names = names(number => this.figures.jacklingLook(number).colour);
  private readonly clocks = new Clocks();
  private readonly dust = new Passings();
  private readonly effects = new Passings();
  /** The effects that go on: what of them falls, falls once, however many say so. */
  private goesOn = new Set<string>();
  private readonly falling = new Map<string, Passing>();
  private readonly flying = new THREE.Group();
  private readonly flights = new Map<string, Flight>();
  /** The effects shown since the last jump, by their lines. */
  private readonly begun = new Set<number>();
  private looks: Looks = NO_LOOKS;
  private shown: Shown | null = null;
  private drawnBlocks: readonly Standing[] | null = null;
  private readonly lights = daylight();
  private weathered = '';
  private weatherEffect: string | undefined;
  private lit: { object: THREE.Object3D; was: [THREE.Mesh, THREE.Material][] } | null = null;
  private pointer: { clientX: number; clientY: number } | null = null;
  private recordSecond = 0;
  private clock = 0;
  private frames = 0;
  private last = performance.now();
  private stopped = false;
  private readonly resized = new ResizeObserver(() => this.resize());

  /** `below`: where a quote goes whose jackling is not in the picture. */
  constructor(box: HTMLElement, below: HTMLElement) {
    this.box = box;
    this.bubbles = new Bubbles(this.below = below);
    this.scene.background = new THREE.Color(COLOURS.sky);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = SEA;
    this.sea.renderOrder = 2;
    this.scene.add(...this.lights, this.sea, this.blocks.object, this.blocks.lively, this.items, this.signs.object, this.names.object, this.flying, this.dust.object, this.effects.object, this.clocks.object);
    const surface = this.labels.domElement;
    surface.className = 'labels';
    box.append(this.renderer.domElement, surface, this.bubbles.node);
    this.filmed = {
      figures: this.figures.all, blocks: this.blocks.object,
      groundFloor: at => this.blocks.groundFloor(at), topAt: (x, y) => this.blocks.topAt(x, y),
      flying: () => this.thrown()?.object.position ?? null, arrive: () => this.figures.arrive(this.recordSecond),
    };
    this.camera = new CameraWork(this.filmed, surface);
    this.camera.onWake = frames => this.wake(frames);
    let pressed: [number, number] | null = null;
    surface.addEventListener('pointerdown', event => { pressed = [event.clientX, event.clientY]; });
    surface.addEventListener('pointerup', event => {
      if (pressed && Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) < CLICK) this.pick(event);
      pressed = null;
    });
    surface.addEventListener('pointermove', event => {
      this.pointer = event.target === surface ? event : null;
      this.wake(1);
    });
    surface.addEventListener('pointerleave', () => { this.pointer = null; this.wake(1); });
    this.resized.observe(box);
    this.resize();
    requestAnimationFrame(() => this.frame());
  }

  reset(jacklingLook: (number: number) => JacklingLook, nameOf: (number: number) => string, looks: Looks): void {
    this.nameOf = nameOf;
    this.figures.jacklingLook = jacklingLook;
    this.looks = looks;
    this.figures.clear();
    this.camera.fitted = false;
    for (const part of this.parts) part.camera.fitted = false;
    this.drawnBlocks = this.drawnItems = this.shown = null;
    this.land();
  }

  dispose(): void {
    this.stopped = true;
    this.resized.disconnect();
    this.split([]);
    this.camera.dispose();
    this.renderer.dispose();
    this.box.replaceChildren();
  }

  /** `jump`: not on from the moment before, so nothing passes on the way. `played`: played through from the moment before, so
   *  what began since is at its start; else it is as far as the record has it. */
  show(shown: Shown, jump: boolean, played: boolean): void {
    const { staged } = shown;
    this.shown = shown;
    if (jump) this.land();
    if (staged.blocks !== this.drawnBlocks || staged.growths !== this.drawnGrowths) {
      if (!jump && this.drawnBlocks) this.changed(this.drawnBlocks, staged);
      this.drawnBlocks = staged.blocks;
      this.drawnGrowths = staged.growths;
      this.blocks.draw(staged.blocks, staged.growths, this.looks.shapes);
      for (const camera of this.cameras()) if (!camera.fitted) camera.fit(staged.blocks.map(block => block.at));
    }
    this.fly(staged.moved, jump);
    this.drawItems(staged.items);
    this.signs.draw(staged.signs);
    this.names.draw(shown.named.places);
    this.clocks.draw(staged.blocks, this.looks.shapes);
    const bodies = [...staged.jacklings, ...staged.figures];
    for (const key of this.figures.show(bodies, this.looks.shapes, shown.aboves, shown.named.jacklings, jump, this.clock, this.recordSecond, played, { of: staged.blocks, at: (x, y, z) => this.blocks.groundAt(x, y, z) })) for (const camera of this.cameras()) camera.lost(key);
    this.showEffects(shown, played);
    this.wake();
  }

  /** The words that show now. */
  speak(words: readonly Words[]): void {
    if (JSON.stringify(words) === JSON.stringify(this.words)) return;
    this.words = words;
    this.wake(1);
  }

  set moment(seconds: number) {
    if (seconds === this.recordSecond) return;
    this.recordSecond = seconds;
    if (this.clocks.ticking || this.flights.size) this.wake(1);
  }

  set weather({ light, sea, sky, effect }: Weather) {
    this.weatherEffect = effect;
    const key = `${light} ${sea} ${sky}`;
    if (key === this.weathered) return;
    this.weathered = key;
    const lit = NIGHT_LIGHT + (1 - NIGHT_LIGHT) * light;
    this.lights.forEach(one => { one.intensity = (one.userData.full ??= one.intensity) * lit; });
    (this.scene.background as THREE.Color).set(sky ?? COLOURS.sky).lerp(NIGHT, 1 - light);
    this.sea.position.y = SEA + sea;
    this.wake();
  }

  filmedThrow(): number | undefined {
    const thrown = this.thrown();
    return thrown && this.camera.withThrow ? partOf(thrown.moved.since, thrown.moved.until, this.recordSecond) : undefined;
  }

  snapshot(wide = 1280): string {
    const sights = [...this.figures.all.values()].filter(figure => figure.sight.visible);
    for (const figure of sights) figure.sight.visible = false;
    this.blocks.ghosts.aim(this.camera.camera.position, this.camera.sights());
    this.camera.draw(this.renderer, this.scene, false);
    const from = this.renderer.domElement, high = Math.round(wide * 9 / 16);
    const width = Math.min(from.width, from.height * 16 / 9), height = width * 9 / 16;
    const picture = Object.assign(document.createElement('canvas'), { width: wide, height: high });
    picture.getContext('2d')!.drawImage(from, (from.width - width) / 2, (from.height - height) / 2, width, height, 0, 0, wide, high);
    for (const figure of sights) figure.sight.visible = true;
    this.wake();
    return picture.toDataURL('image/jpeg', 0.86);
  }

  still(): string {
    this.figures.arrive(this.recordSecond);
    this.camera.cut();
    return this.snapshot();
  }

  follow(key: string | null): void { this.camera.follow(key); }
  shoot(shot?: Filming): void {
    this.split([]);
    this.camera.shoot(shot);
  }
  along(part: number): void { for (const camera of this.cameras()) camera.along(part); }
  direct(on: boolean): void { this.camera.direct(on); }
  /** A film takes the camera, or gives it back: held, nothing on the stage answers the pointer. */
  hold(held: boolean): void {
    this.camera.hold(held);
    this.wake();
  }
  film(on: boolean): void {
    this.filming = on;
    for (const camera of this.cameras()) camera.film(on);
  }
  beside(covered: number): void {
    this.covered = covered;
    if (this.camera.beside(covered)) this.resize();
  }

  /** Several cameras at once, each in its part of the picture, from two up; fewer end it. Each jackling's labels show in
   *  the first part that is on it, the rest in the first part. */
  split(shots: readonly Filming[]): void {
    const wanted = shots.length >= 2 ? shots.length : 0, had = this.parts.length;
    if (wanted && !had) for (const label of this.labels.domElement.children) (label as HTMLElement).style.display = 'none';
    while (this.parts.length > wanted) {
      const part = this.parts.pop()!;
      part.camera.dispose();
      part.bubbles.dispose();
      part.box.remove();
    }
    while (this.parts.length < wanted) {
      const box = Object.assign(document.createElement('div'), { className: 'part' }), bubbles = new Bubbles(this.below), camera = new CameraWork(this.filmed, document.createElement('div'));
      camera.onWake = frames => this.wake(frames);
      camera.film(this.filming);
      if (this.drawnBlocks) camera.fit(this.drawnBlocks.map(block => block.at));
      box.append(bubbles.node);
      this.box.insertBefore(box, this.labels.domElement);
      this.parts.push({ camera, labels: new CSS2DRenderer({ element: box }), bubbles, box, rect: [0, 0, 1, 1], on: 1 });
    }
    shots.forEach((shot, i) => this.parts[i]?.camera.shoot(shot));
    if (wanted !== had) this.resize();
  }

  /** How far each part of a split picture is on, its labels with it. */
  partsOn(on: readonly number[]): void {
    for (const [i, part] of this.parts.entries()) {
      if (part.on === on[i]) continue;
      part.on = on[i]!;
      part.box.style.setProperty('--on', String(part.on));
      this.wake(2);
    }
  }

  private cameras(): CameraWork[] {
    return [this.camera, ...this.parts.map(part => part.camera)];
  }

  private wake(frames = 20): void {
    this.frames = Math.max(this.frames, frames);
  }

  private resize(): void {
    const { clientWidth: wide, clientHeight: high } = this.box;
    if (!wide || !high) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(wide, high);
    this.labels.setSize(wide, high);
    this.bubbles.size(wide, high);
    this.camera.resize(wide, high);
    const across = wide * (1 - this.covered);
    for (const [i, part] of this.parts.entries()) {
      const [x, y, w, h] = LAYOUTS[this.parts.length]![i]!;
      const left = x * across + (x > 0 ? SEAM / 2 : 0), right = (x + w) * across - (x + w < 1 ? SEAM / 2 : 0);
      const top = y * high + (y > 0 ? SEAM / 2 : 0), bottom = (y + h) * high - (y + h < 1 ? SEAM / 2 : 0);
      part.rect = [Math.round(left), Math.round(top), Math.round(right - left), Math.round(bottom - top)];
      Object.assign(part.box.style, { left: `${part.rect[0]}px`, top: `${part.rect[1]}px` });
      part.labels.setSize(part.rect[2], part.rect[3]);
      part.bubbles.size(part.rect[2], part.rect[3]);
      part.camera.resize(part.rect[2], part.rect[3]);
    }
    this.wake();
  }

  private pass(passing: Passing, among = this.dust): void {
    among.add(passing, this.clock);
    this.wake(2);
  }

  /** Where a thing is to be seen: a figure at its middle, one that is held in its holder's hand, else the middle of its cell. */
  private pointOfThing(ref: Ref, things: ReadonlyMap<string, ThingState>): THREE.Vector3 | undefined {
    const figure = this.figures.all.get(keyOf(ref));
    if (figure) return figure.group.position.clone().setY(figure.group.position.y + TALL * 0.6);
    const thing = thingOf(things, ref);
    if (!thing) return undefined;
    if (isPosition(thing.at)) return spot(...middleOfCell(thing.at));
    return thing.heldBy === undefined ? undefined : this.pointOfThing({ what: JACKLING, id: thing.heldBy }, things);
  }

  /** Every effect that goes on at this moment is shown, however the moment was reached. */
  private showEffects({ going, things }: Shown, played: boolean): void {
    this.goesOn = new Set([this.weatherEffect ?? [], ...going.map(one => one.line.type === 'effect' ? one.line.what : [])].flat());
    this.fall();
    for (const one of going) {
      if (one.line.type !== 'effect' || this.begun.has(one.number)) continue;
      this.begun.add(one.number);
      const effect = one.line, ago = played ? 0 : this.recordSecond - effect.t, since = this.clock - ago * 1000, at = effect.at && isPosition(effect.at) ? spot(...middleOfCell(effect.at)) : undefined;
      const of = effect.thing && this.pointOfThing(effect.thing, things), here = at ?? of;
      for (const show of effectOf(this.looks, effect)?.shows ?? []) {
        if (show.shows === 'bursts' && here) this.pass(sparkle(here, since, Math.round(Math.min(4, Math.max(0.25, show.size ?? 1)) * 4) / 4, show.colour), this.effects);
        else if (show.shows === 'links' && of && at) this.pass(link(of, at, since, show.colour), this.effects);
        else if (show.shows === 'rises' && here && effect.text) this.pass(risingWords(here, effect.text, since), this.effects);
        else if (show.shows === 'shakes') for (const camera of this.cameras()) camera.jolt(ago);
      }
    }
  }

  /** All that falls of the effects that go on is there, as soon as there is room for it, and nothing else is. */
  private fall(): void {
    const wanted = new Map<string, Extract<Show, { shows: 'falls' }>>([...this.goesOn].flatMap(what => (Object.hasOwn(this.looks.effects, what) ? this.looks.effects[what]!.shows : [])
      .flatMap((show, at) => (show.shows === 'falls' ? [[`${what} ${at}`, show] as const] : []))));
    for (const [key, one] of this.falling) {
      if (wanted.has(key)) continue;
      this.effects.remove(one);
      this.falling.delete(key);
    }
    const { at, wide } = this.camera.whole;
    for (const [key, { colour, many, speed }] of wanted) {
      if (this.falling.has(key) || !this.effects.room) continue;
      const one = falls(at, wide, colour, many, speed, this.clock - this.recordSecond * 1000);
      this.falling.set(key, one);
      this.pass(one, this.effects);
    }
  }

  private changed(before: readonly Standing[], now: Staged): void {
    const is = new Map(now.blocks.map(block => [cellOf(block.at), block]));
    const slid = new Set(now.moved.filter(one => one.whole).map(one => cellOf(one.route[0]!)));
    for (const block of before) {
      const cell = cellOf(block.at), then = is.get(cell);
      if (then?.wears === block.wears || block.look.surface || (!then && slid.has(cell))) continue;
      const at = middleOf(block.at);
      if (!then) this.pass(puff(at, block.worn.colour ?? '#888', this.clock));
      else if (isPlain(block) && isPlain(then)) this.pass(sparkle(at, this.clock));
    }
  }

  private thrown(): Flight | undefined {
    for (const flight of this.flights.values()) if (!flight.moved.whole) return flight;
    return undefined;
  }

  private fly(moved: readonly Moved[], jump: boolean): void {
    const now = new Map(moved.map(one => [`${one.key} ${one.since}`, one]));
    for (const [key, flight] of this.flights) {
      if (now.has(key)) continue;
      const end = spot(...flight.moved.route.at(-1)!);
      if (!jump && !flight.moved.whole) for (const camera of this.cameras()) camera.landed(end);
      if (!jump) this.landed(end);
      this.flying.remove(flight.object);
      flight.material?.dispose();
      this.flights.delete(key);
    }
    for (const [key, one] of now) {
      if (this.flights.has(key)) continue;
      let object: THREE.Object3D, material: THREE.Material | null = null;
      const look = shapeOf(this.looks.shapes, one.worn.shape);
      if (one.whole && !look) {
        object = new THREE.Mesh(this.blocks.cube, material = blockMaterial(one));
        object.scale.setScalar(BLOCK_SCALE);
      } else object = held(look, one.worn.colour);
      this.flying.add(object);
      this.flights.set(key, { moved: one, object, material });
      if (!one.whole && !jump) for (const camera of this.cameras()) camera.threw(spot(...one.route[0]!), spot(...one.route.at(-1)!));
    }
    this.move();
  }

  private move(): void {
    for (const { moved, object } of this.flights.values()) {
      object.position.copy(spot(...along(moved.route, partOf(moved.since, moved.until, this.recordSecond))));
    }
  }

  /** Nothing is on its way any more. */
  private land(): void {
    this.dust.clear();
    this.effects.clear();
    this.goesOn.clear();
    this.falling.clear();
    for (const flight of this.flights.values()) flight.material?.dispose();
    this.flights.clear();
    this.flying.clear();
    this.begun.clear();
  }

  private landed(at: THREE.Vector3): void {
    const x = Math.floor(at.x), y = Math.floor(-at.z), top = this.blocks.at([x, y, this.blocks.topAt(x, y)]);
    if (!top || top.look.surface === 'water') this.pass(splash(at, this.clock));
  }

  private drawItems(items: Staged['items']): void {
    if (this.drawnItems === items) return;
    this.drawnItems = items;
    this.items.clear();
    this.itemRigs = [];
    items.forEach(({ thing, at: [x, y, z], turn, tilt, worn, drawn }, at) => {
      const made = lying(shapeOf(this.looks.shapes, worn.shape), { colour: worn.colour, opacity: worn.opacity, seed: at, holds: when => holds(when, thing) });
      if (worn.lying) laidDown(made.rig.object);
      made.object.position.copy(spot(x + 0.5, y + 0.5, z));
      orient(made.object, turn, tilt);
      if (drawn.writing !== undefined) made.object.userData.note = drawn.writing;
      this.items.add(made.object);
      if (made.rig.alive) this.itemRigs.push(made.rig);
    });
  }

  private pointedAt(event: { clientX: number; clientY: number }, ground = true): { body?: string; note?: THREE.Object3D; land?: THREE.Intersection } {
    const area = this.labels.domElement.getBoundingClientRect(), eye = this.camera.camera, ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - area.left) / area.width) * 2 - 1, -((event.clientY - area.top) / area.height) * 2 + 1), eye);
    const farTo = (object: THREE.Object3D) => ray.ray.intersectBox(new THREE.Box3().setFromObject(object).expandByScalar(PICK), new THREE.Vector3())?.distanceTo(eye.position);
    let near: { body?: string; note?: THREE.Object3D; far: number } | null = null;
    for (const [id, figure] of this.figures.all) {
      const far = farTo(figure.group);
      if (far !== undefined && (!near || far < near.far)) near = { body: id, far };
    }
    for (const item of this.items.children) {
      const far = item.userData.note === undefined ? undefined : farTo(item);
      if (far !== undefined && (!near || far < near.far)) near = { note: item, far };
    }
    if (!near && !ground) return {};
    const land = ray.intersectObjects([this.blocks.object, this.sea], true)[0];
    return near && (!land || near.far <= land.distance) ? { body: near.body, note: near.note } : { land };
  }

  private hover(): void {
    const on = this.pointer && !this.camera.dragging && !this.camera.held ? this.pointedAt(this.pointer, false) : {};
    const object = on.body !== undefined ? this.figures.all.get(on.body)!.group.children[0]! : on.note ?? null;
    if (object === (this.lit?.object ?? null)) return;
    for (const [mesh, own] of this.lit?.was ?? []) {
      (mesh.material as THREE.Material).dispose();
      mesh.material = own;
    }
    this.lit = null;
    if (object) {
      const was: [THREE.Mesh, THREE.Material][] = [], copies = new Map<THREE.Material, THREE.Material>();
      object.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        const own = part.material as THREE.Material;
        let copy = copies.get(own);
        if (!copy) {
          copies.set(own, copy = own.clone());
          if ('emissive' in copy && copy.emissive instanceof THREE.Color) copy.emissive.add(HOVER_GLOW);
        }
        was.push([part, own]);
        part.material = copy;
      });
      this.lit = { object, was };
    }
    this.labels.domElement.style.cursor = object ? 'pointer' : '';
    this.wake();
  }

  private pick(event: PointerEvent): void {
    if (this.camera.held) return;
    const { body, note, land } = this.pointedAt(event);
    if (body !== undefined) this.onPick(body);
    else if (note) this.onNote(note.userData.note, new DOMRect(event.clientX - 12, event.clientY - 12, 24, 24));
    else if (land) this.camera.goTo(land.point);
  }

  private frame(): void {
    if (this.stopped) return;
    requestAnimationFrame(() => this.frame());
    const now = performance.now(), passed = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden || this.frames <= 0) return;
    this.frames--;
    this.hover();
    const staged = passed * this.pace, seconds = (this.clock += staged * 1000) / 1000;
    if (this.figures.step(staged, passed, this.clock, this.pace)) this.wake(4);
    if (this.flights.size) this.move();
    let lives = this.blocks.live(seconds);
    for (const rig of this.itemRigs) lives = rig.live(seconds) || lives;
    this.clocks.at(this.recordSecond, this.phaseLeft);
    this.dust.at(this.clock);
    this.effects.at(this.clock);
    this.fall();
    if (this.pace > 0 && (lives || this.dust.any || this.effects.any)) this.wake(2);
    this.camera.step(passed, now);
    if (this.parts.length) this.drawSplit(passed, now);
    else {
      this.blocks.ghosts.aim(this.camera.camera.position, this.camera.sights());
      this.camera.draw(this.renderer, this.scene);
      this.labels.render(this.scene, this.camera.camera);
    }
    this.drawWords(passed);
  }

  private clear(): Box[] {
    const area = this.box.getBoundingClientRect();
    return this.over().flatMap(node => {
      const { left, top, width, height } = node.getBoundingClientRect();
      return width && height ? [{ left: left - area.left, top: top - area.top, right: left - area.left + width, bottom: top - area.top + height }] : [];
    });
  }

  /** Words show once: in the first part of a split picture that is on their jackling, else in the first. */
  private drawWords(passed: number): void {
    const heads = this.figures.heads(), partOf = (who: number) => Math.max(0, this.parts.findIndex(part => part.camera.framed().some(key => this.figures.all.get(key)?.number === who)));
    const told = this.words.map(words => {
      const name = this.nameOf(words.who), known = this.shown?.named.jacklings.get(words.who)?.called.some(({ text }) => text === name);
      return { ...words, colour: this.figures.jacklingLook(words.who).colour, ...!known && { name } };
    });
    const slides = [this.bubbles.draw(this.parts.length ? [] : told, heads, this.camera.camera, this.covered, this.words.length ? this.clear() : [], passed),
      ...this.parts.map((part, i) => part.bubbles.draw(told.filter(({ who }) => partOf(who) === i), heads, part.camera.camera, 0, [], passed))];
    if (slides.includes(true)) this.wake(1);
  }

  /** Each part's picture in its place, sharp throughout, and each part's labels: of the jacklings it is on, and in the
   *  first part all others. */
  private drawSplit(passed: number, now: number): void {
    const { width, height } = this.renderer.getSize(new THREE.Vector2()), parts = this.parts, onPart = new Map<THREE.Object3D, number>();
    for (const [i, part] of [...parts.entries()].reverse()) {
      part.camera.step(passed, now);
      for (const key of part.camera.framed()) {
        const figure = this.figures.all.get(key);
        if (figure) onPart.set(figure.group, i);
      }
    }
    this.renderer.clear();
    this.renderer.setScissorTest(true);
    for (const part of parts.filter(one => one.on > 0)) {
      const [x, y, wide, high] = part.rect;
      this.renderer.setViewport(x, height - y - high, wide, high);
      this.renderer.setScissor(x, height - y - high, wide, high);
      this.blocks.ghosts.aim(part.camera.camera.position, part.camera.sights());
      part.camera.draw(this.renderer, this.scene, false, false);
    }
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, height);
    // One part of the scene at a time, so that each label is placed by one camera only: it takes any object.
    for (const child of this.scene.children) {
      const part = parts[onPart.get(child) ?? 0]!;
      part.labels.render(child as THREE.Scene, part.camera.camera);
    }
  }
}
