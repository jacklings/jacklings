// The camera on the stage: a person turns it by hand, while a scene plays it films by itself, and
// a film's take or the live camera has it film a shot, with the views and moves format names.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { fromItself, type CameraMove, type CameraView } from '@jacklings/scene';
import type { Figure } from './figures.ts';
import { TALL, spot } from './space.ts';

/** `on` null: all the jacklings. `angle` (radians): a cut, filmed from that side; with `whip` the look swings there fast. */
export interface Filming { on: string | null; with?: string; at?: [number, number]; close?: boolean; view?: CameraView; move?: CameraMove; seconds?: number; angle?: number; whip?: true }

export interface Filmed {
  figures: ReadonlyMap<string, Figure>;
  blocks: THREE.Object3D;
  groundFloor(at: THREE.Vector3): number;
  topAt(x: number, y: number): number;
  flying(): THREE.Vector3 | null;
  arrive(): void;
}

const OUTSIDE: Record<CameraView, { tilt?: number; reach: number; raised: number; tipped?: number } | null> = {
  shoulder: null, flight: null, eyes: null, chase: null,
  low: { tilt: 1.47, reach: 0.7, raised: 0.5 },
  top: { tilt: 0.1, reach: 1.15, raised: 0 },
  askew: { reach: 0.9, raised: 0.2, tipped: 0.32 },
};
const NEAR: Record<CameraView, boolean> = { shoulder: true, low: true, top: false, flight: false, askew: false, eyes: false, chase: true };
/** A view from a jackling itself, in blocks along the way it looks (back where less than 0), to its side and up: where the
 *  camera is, and what it looks at unless the take looks at "with" or "at". `follows`: it looks where the jackling goes,
 *  whatever the take looks at. `sharp`: whom it keeps in focus. */
const ITSELF: Partial<Record<CameraView, { eye: [ahead: number, aside: number, up: number]; looks: [ahead: number, up: number]; follows?: true; sharp: 'on' | 'with' }>> = {
  shoulder: { eye: [-3.4, 1.1, TALL + 1.1], looks: [3, 0.3], sharp: 'with' },
  eyes: { eye: [0.35, 0, TALL * 0.85], looks: [6, TALL * 0.7], sharp: 'with' },
  chase: { eye: [-2.2, 0, TALL * 0.9], looks: [2.5, TALL * 0.5], follows: true, sharp: 'on' },
};
const CIRCLING = 0.3;
type Sweep = readonly [round: number, over: number];
const SWEEPS: readonly Sweep[] = [[1, 0], [-0.7, 0.7], [0.7, -0.7], [-1, 0], [0.7, 0.7], [-0.7, -0.7], [0, 1]];
const STEEP = [0.3, 1.3] as const;
/** Seconds a crash zoom takes. */
const CRASH = 0.35;
const MOVED: Record<CameraMove, (over: number, seconds: number) => { reach: number; turn?: number; dolly?: true; tilt?: number; shakes?: number; zoom?: number }> = {
  in: over => ({ reach: 1.3 - 0.55 * over }),
  out: over => ({ reach: 0.7 + 0.8 * over }),
  around: (over, seconds) => ({ reach: 1, turn: Math.min(Math.PI * 2, Math.max(1, CIRCLING * seconds)) * over }),
  widen: over => ({ reach: 1.5 - over, dolly: true }),
  narrow: over => ({ reach: 0.5 + over, dolly: true }),
  rise: over => ({ reach: 0.55 + 1.25 * over, tilt: 1.4 - 1.1 * over }),
  shake: () => ({ reach: 0.85, shakes: 1 }),
  crash: (over, seconds) => ({ reach: 1, zoom: 1 - 0.68 * eased(Math.min(1, over * seconds / CRASH)) }),
};
const SWAY = 0.012, SWAYS = 0.6, JOLT = 4, JOLT_SECONDS = 0.45;
const WHIP_SECONDS = 0.3, WHIP_SMEAR = 0.06;
const APERTURE = 0.0018, MOST_BLUR = 0.007, SHARP_DEPTH = 1;
const SMEAR = {
  uniforms: { tDiffuse: { value: null }, way: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 way; varying vec2 vUv;
    void main() { vec4 sum = vec4(0.0); for (int i = 0; i < 12; i++) sum += texture2D(tDiffuse, vUv + way * (float(i) / 11.0 - 0.5)); gl_FragColor = sum / 12.0; }`,
};
const DOLLY = [8, 100] as const;
const LIFTS = [1, 0.65];
const FOV = 42, WIDE = 16 / 9, MOST_FOV = 70;
const ORBIT = 150, BREATH = 55, NOD = 80, STAY = 7, DRIFT = 0.6;

const up = (high: number) => new THREE.Vector3(0, high, 0);
const eased = (part: number) => part * part * (3 - 2 * part);

export class CameraWork {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 500);
  readonly controls: OrbitControls;
  onUndirect: () => void = () => {};
  onUnfollow: () => void = () => {};
  onWake: (frames?: number) => void = () => {};
  dragging = false;
  fitted = false;

  private readonly filmed: Filmed;
  private ownView = FOV;
  private covered = 0;
  private tipped = 0;
  private shakes = 0;
  private clock = 0;
  private jolted = -Infinity;
  private whipFrom: THREE.Quaternion | null = null;
  private whipLeft = 0;
  private sharp: { focus: number; apart: number } | null = null;
  private effects: { composer: EffectComposer; bokeh: BokehPass; smear: ShaderPass } | null = null;
  private aim: THREE.Vector3 | null = null;
  private followed: string | null = null;
  private directing = false;
  private playing = false;
  private orbited = 0;
  private far = 20;
  private readonly middle = new THREE.Vector3();
  private star: string | null = null;
  private starSince = 0;
  private shot: Filming | null = null;
  private side = 0;
  private part = 0;
  private cutNow = false;
  private lift = 1;
  private place: THREE.Vector3 | null = null;
  private sweeps = 0;
  private thrown: { from: THREE.Vector3; to: THREE.Vector3; turned: number; sweep: Sweep } | null = null;

  constructor(filmed: Filmed, surface: HTMLElement) {
    this.filmed = filmed;
    this.controls = new OrbitControls(this.camera, surface);
    this.controls.maxPolarAngle = Math.PI / 2.05;
    this.controls.addEventListener('change', () => this.onWake());
    // A person's hand wins: turning or zooming keeps a followed body in the middle, panning away ends following.
    let before = new THREE.Vector3(), from = new THREE.Vector3();
    this.controls.addEventListener('start', () => {
      this.aim = null;
      this.dragging = true;
      before = this.controls.target.clone();
      from = this.camera.position.clone();
    });
    this.controls.addEventListener('end', () => {
      if (!this.dragging) return;
      this.dragging = false;
      if (this.directing && this.camera.position.distanceTo(from) > 0.05) this.undirect();
      if (this.followed !== null && this.controls.target.distanceTo(before) > 0.05) this.unfollow();
    });
  }

  /** Whether a film holds it: then no hand moves it. */
  get held(): boolean {
    return !this.controls.enabled;
  }

  /** Taken by a film, it leaves the hand that is on it, and where that had moved it. */
  hold(held: boolean): void {
    if (held === this.held) return;
    this.controls.enabled = !held;
    if (!held) return;
    this.dragging = false;
    this.aim = null;
    if (this.fitted) this.overview();
  }

  get shooting(): boolean {
    return this.shot !== null && this.fitted && !this.dragging;
  }

  get smears(): boolean {
    return this.whipLeft > 0;
  }

  get following(): string | null {
    return this.followed;
  }

  get withThrow(): boolean {
    return this.thrown !== null;
  }

  resize(wide: number, high: number): void {
    this.effects?.composer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.effects?.composer.setSize(wide, high);
    // Narrower than 16:9 it sees as far to the sides as at 16:9: the stage stays whole, with more above and below.
    const aspect = wide / high, tan = Math.tan(FOV * Math.PI / 360);
    this.camera.aspect = aspect;
    this.camera.fov = this.ownView = aspect < WIDE ? Math.min(MOST_FOV, Math.atan(tan * WIDE / aspect) * 360 / Math.PI) : FOV;
    this.camera.updateProjectionMatrix();
    if (this.covered) this.camera.setViewOffset(wide, high, wide * this.covered / 2, 0, wide, high);
    else this.camera.clearViewOffset();
  }

  beside(covered: number): boolean {
    if (covered === this.covered) return false;
    this.covered = covered;
    return true;
  }

  fit(blocks: readonly (readonly [number, number, number, ...unknown[]])[]): void {
    if (!blocks.length) return;
    this.fitted = true;
    const box = new THREE.Box3();
    for (const [x, y, z] of blocks) box.expandByPoint(spot(x + 0.5, y + 0.5, z + 0.5));
    const middle = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const far = Math.max(size.x, size.z, 8) * 1.4;
    this.far = far * 1.25;
    this.middle.set(middle.x, 0, middle.z);
    this.overview();
  }

  private overview(): void {
    const { at, wide } = this.whole;
    this.controls.target.copy(at);
    this.camera.position.set(at.x, wide * 0.75, at.z + wide);
    this.controls.update();
  }

  goTo(point: THREE.Vector3): void {
    if (this.followed !== null) this.unfollow();
    if (this.directing) this.undirect();
    this.aim = point.clone();
    this.onWake(60);
  }

  follow(id: string | null): void {
    this.followed = id;
    this.aim = null;
    this.onWake(60);
  }

  lost(id: string): void {
    if (id === this.followed) this.unfollow();
  }

  direct(on: boolean): void {
    this.directing = on;
    this.onWake();
  }

  film(on: boolean): void {
    this.playing = on;
    this.onWake();
  }

  shoot(shot?: Filming): void {
    if (!shot) { this.shot = this.place = this.thrown = null; this.cutNow = false; this.whipLeft = 0; this.see(this.ownView); return; }
    if (shot.angle !== undefined || shot.view !== 'flight') this.thrown = null;
    this.shot = shot;
    this.followed = this.aim = null;
    if (shot.angle !== undefined) {
      this.side = shot.angle;
      this.cutNow = true;
      this.whipFrom = shot.whip ? this.camera.quaternion.clone() : null;
      this.whipLeft = shot.whip ? WHIP_SECONDS : 0;
    }
    this.place = null;
    if (shot.at) {
      const [x, y] = shot.at.map(Math.floor) as [number, number];
      this.place = spot(x + 0.5, y + 0.5, this.filmed.topAt(x, y) + 1);
    }
    this.onWake(60);
  }

  along(part: number): void {
    if (part === this.part) return;
    this.part = Math.max(0, Math.min(1, part));
    if (this.shot) this.onWake(2);
  }

  threw(from: THREE.Vector3, to: THREE.Vector3): void {
    if (this.shot?.view === 'flight') this.thrown = { from, to, turned: 0, sweep: SWEEPS[this.sweeps++ % SWEEPS.length]! };
  }

  landed(at: THREE.Vector3): void {
    if (this.shot && at.distanceTo(this.controls.target) < this.camera.position.distanceTo(this.controls.target) / 2) this.jolted = this.clock;
  }

  /** `ago`: how many seconds ago it was hit. */
  jolt(ago: number): void {
    this.jolted = this.clock - ago;
    this.onWake(4);
  }

  cut(): void {
    if (!this.shot || !this.fitted) return;
    this.cutNow = true;
    this.whipLeft = 0;
    this.shotStep(0);
  }

  step(passed: number, now: number): void {
    const shooting = this.shooting;
    if (!shooting) { this.tipped = this.shakes = this.whipLeft = 0; this.sharp = null; }
    if (shooting) this.shotStep(passed);
    else if (this.directing && this.playing && !this.dragging) this.orbit(passed, now);
    if (!shooting) this.see(this.ownView);
    const followed = this.followed === null || this.dragging ? undefined : this.filmed.figures.get(this.followed);
    if (followed) this.aim = followed.group.position.clone();
    if (this.aim) {
      const step = this.aim.clone().sub(this.controls.target).multiplyScalar(Math.min(1, passed * 6));
      this.controls.target.add(step);
      this.camera.position.add(step);
      if (this.controls.target.distanceTo(this.aim) < 0.02) this.aim = null;
      else this.onWake(4);
    }
    // Its limits are for the person's hand, not for a shot.
    if (!shooting) this.controls.update();
    this.tremble(passed);
  }

  sights(): THREE.Vector3[] {
    const shot = this.shooting ? this.shot : null;
    return [shot?.on, shot?.with].flatMap(id => {
      const figure = id === undefined || id === null ? undefined : this.filmed.figures.get(id);
      return figure?.group.visible ? [figure.group.position.clone().add(up(TALL * 0.5))] : [];
    });
  }

  /** The keys of the jacklings the shot is on. */
  framed(): string[] {
    return [this.shot?.on, this.shot?.with].filter((key): key is string => typeof key === 'string');
  }

  /** `blurs`: what is not in focus is blurred, where the shot has a focus. */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, smears = this.smears, blurs = true): void {
    if ((this.sharp === null || !blurs) && !smears) { renderer.render(scene, this.camera); return; }
    if (!this.effects) {
      const { width, height } = renderer.getSize(new THREE.Vector2());
      const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(width, height, { samples: 4, type: THREE.HalfFloatType }));
      const bokeh = new BokehPass(scene, this.camera, { aperture: APERTURE, maxblur: MOST_BLUR }), smear = new ShaderPass(SMEAR);
      composer.setPixelRatio(Math.min(devicePixelRatio, 2));
      composer.setSize(width, height);
      for (const pass of [new RenderPass(scene, this.camera), bokeh, smear, new OutputPass()]) composer.addPass(pass);
      this.effects = { composer, bokeh, smear };
    }
    const { composer, bokeh, smear } = this.effects;
    bokeh.enabled = this.sharp !== null;
    if (this.sharp) {
      const uniforms = bokeh.uniforms as Record<string, THREE.IUniform>;
      uniforms.focus!.value = this.sharp.focus;
      uniforms.aperture!.value = APERTURE * Math.min(1, SHARP_DEPTH / (this.sharp.apart / 2));
    }
    smear.enabled = smears;
    smear.uniforms.way!.value.set(WHIP_SMEAR * Math.sin(Math.PI * (1 - this.whipLeft / WHIP_SECONDS)), 0);
    composer.render();
  }

  dispose(): void {
    for (const pass of this.effects?.composer.passes ?? []) pass.dispose();
    this.effects?.composer.dispose();
    this.controls.dispose();
  }

  private undirect(): void {
    this.directing = false;
    this.onUndirect();
  }

  private unfollow(): void {
    this.followed = null;
    this.onUnfollow();
  }

  /** The middle of the stage, and how wide it is. */
  get whole(): { at: THREE.Vector3; wide: number } {
    return { at: this.middle.clone(), wide: this.far / 1.25 };
  }

  private everyone(): { at: THREE.Vector3; wide: number } {
    const all = [...this.filmed.figures.values()].filter(figure => figure.jackling).map(figure => figure.group.position);
    if (!all.length) return { at: this.middle.clone(), wide: this.far * 0.75 };
    const box = new THREE.Box3().setFromPoints(all), size = box.getSize(new THREE.Vector3());
    return { at: box.getCenter(new THREE.Vector3()), wide: Math.min(this.far * 0.75, Math.max(18, Math.max(size.x, size.z) * 1.5 + 10)) };
  }

  private framing(): { eye: THREE.Vector3; target: THREE.Vector3; keptReach?: number; tipped?: number; zoom?: number } {
    const shot = this.shot!, { figures } = this.filmed;
    const figure = shot.on === null ? undefined : figures.get(shot.on), other = shot.with === undefined ? undefined : figures.get(shot.with);
    const at = figure?.group.position.clone(), looked = other?.group.position.clone().add(up(TALL * 0.6)) ?? this.place?.clone();
    const itself = at && shot.view ? ITSELF[shot.view] : undefined;
    if (at && itself) {
      const facing = new THREE.Vector3(Math.sin(figure!.group.rotation.y), 0, Math.cos(figure!.group.rotation.y));
      const way = looked && !itself.follows ? looked.clone().sub(at).setY(0) : facing;
      if (way.lengthSq() < 0.01) way.set(0, 0, 1);
      way.normalize();
      const [ahead, aside, high] = itself.eye, [further, raised] = itself.looks;
      const target = (!itself.follows && looked) || at.clone().add(way.clone().multiplyScalar(further)).add(up(raised));
      return { eye: at.clone().add(way.clone().multiplyScalar(ahead)).add(new THREE.Vector3(way.z, 0, -way.x).multiplyScalar(aside)).add(up(high)), target };
    }
    if (shot.view === 'flight' && this.thrown) {
      const { from, to, turned, sweep: [round, over] } = this.thrown, flying = this.filmed.flying();
      const across = Math.atan2(to.x - from.x, to.z - from.z) + Math.PI / 2, reach = Math.max(7, from.distanceTo(to) * 0.9 + 4);
      const target = flying?.clone() ?? to.clone();
      const beside = new THREE.Spherical(flying ? reach : Math.max(6, reach * 0.6), Math.min(STEEP[1], Math.max(STEEP[0], (over < 0 ? STEEP[0] : 1.15) - over * turned)),
                                         (Math.cos(across - this.side) >= 0 ? across : across + Math.PI) + round * turned);
      return { eye: target.clone().add(new THREE.Vector3().setFromSpherical(beside)), target };
    }
    let target: THREE.Vector3, reach: number, tilt = 1.1, side = this.side;
    if (at && other) {
      const second = other.group.position, across = Math.atan2(second.x - at.x, second.z - at.z) + Math.PI / 2;
      target = at.clone().add(second).multiplyScalar(0.5).add(up(TALL * 0.5));
      reach = Math.max(7, at.distanceTo(second) * 1.1 + 5) * (shot.close ? 0.75 : 1);
      side = Math.cos(across - side) >= 0 ? across : across + Math.PI;
      tilt = 1.2;
    } else if (at) {
      target = at.add(up(TALL * 0.5));
      reach = shot.close ? Math.max(6, this.far * 0.08) : Math.max(13, this.far * 0.24);
    } else if (this.place) {
      target = this.place.clone();
      reach = shot.close ? 5 : 10;
      tilt = 1;
    } else {
      const all = this.everyone();
      target = all.at;
      reach = all.wide;
      tilt = 0.92;
    }
    const outside = shot.view ? OUTSIDE[shot.view] : null, moved = shot.move ? MOVED[shot.move](eased(this.part), shot.seconds ?? 4) : null;
    if (outside) { tilt = outside.tilt ?? tilt; reach *= outside.reach; target.y += outside.raised; }
    tilt = moved?.tilt ?? tilt;
    const keptReach = moved?.dolly ? reach : undefined;
    reach *= moved?.reach ?? 1;
    side += moved?.turn ?? 0.03 * this.part * (shot.seconds ?? 4);
    return { eye: target.clone().add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(reach, tilt * this.lift, side))), target, keptReach, tipped: outside?.tipped, zoom: moved?.zoom };
  }

  private clear({ eye, target }: { eye: THREE.Vector3; target: THREE.Vector3 }): boolean {
    const way = eye.clone().sub(target), far = way.length();
    return !new THREE.Raycaster(target, way.normalize(), 1.2, far - 0.3).intersectObjects(this.filmed.blocks.children, true).length;
  }

  private findSide(): void {
    const asked = this.side, view = this.shot!.view;
    this.lift = 1;
    if (fromItself(view) || view === 'top') return;
    for (const lift of LIFTS) {
      for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.8]) {
        this.side = asked + turn;
        this.lift = lift;
        if (this.clear(this.framing())) return;
      }
    }
    this.side = asked;
    this.lift = LIFTS.at(-1)!;
  }

  private shotStep(passed: number): void {
    if (this.cutNow) {
      this.filmed.arrive();
      this.findSide();
    }
    const flying = this.filmed.flying() && this.thrown;
    if (this.thrown && this.playing) this.thrown.turned += CIRCLING * passed;
    const { eye, target, keptReach, tipped = 0, zoom = 1 } = this.framing(), shot = this.shot!, ease = this.cutNow ? 1 : Math.min(1, passed * (flying ? 8 : 4));
    this.controls.target.lerp(target, ease);
    this.camera.position.lerp(eye, ease);
    this.camera.position.y = Math.max(this.camera.position.y, this.filmed.groundFloor(this.camera.position));
    this.camera.lookAt(this.controls.target);
    this.tipped += (tipped - this.tipped) * ease;
    this.camera.rotateZ(this.tipped);
    this.whipLeft = Math.max(0, this.whipLeft - passed);
    if (this.whipLeft > 0 && this.whipFrom) this.camera.quaternion.slerpQuaternions(this.whipFrom, this.camera.quaternion.clone(), eased(1 - this.whipLeft / WHIP_SECONDS));
    this.shakes = (shot.move && MOVED[shot.move](this.part, shot.seconds ?? 4).shakes) || 0;
    this.sharp = shot.close || (shot.view && NEAR[shot.view]) ? this.sharpOf(shot) : null;
    if (keptReach) {
      const tan = Math.tan(this.ownView * Math.PI / 360) * keptReach / this.camera.position.distanceTo(this.controls.target);
      this.see(Math.min(DOLLY[1], Math.max(DOLLY[0], Math.atan(tan) * 360 / Math.PI)));
    } else this.see(this.ownView * zoom);
    this.cutNow = false;
    if (this.camera.position.distanceTo(eye) > 0.01 || this.whipLeft > 0) this.onWake(4);
  }

  private sharpOf(shot: Filming): { focus: number; apart: number } {
    const ahead = this.camera.getWorldDirection(new THREE.Vector3()), depth = (at: THREE.Vector3) => at.clone().sub(this.camera.position).dot(ahead);
    const itself = shot.view ? ITSELF[shot.view] : undefined;
    const depths = (itself ? [shot[itself.sharp]] : [shot.on, shot.with]).flatMap(id => {
      const figure = id === undefined || id === null ? undefined : this.filmed.figures.get(id);
      return figure ? [depth(figure.group.position.clone().add(up(TALL * 0.5)))] : [];
    });
    if (!depths.length) depths.push(depth(this.controls.target));
    const near = Math.min(...depths), far = Math.max(...depths);
    return { focus: (near + far) / 2, apart: far - near };
  }

  /** It only turns the camera, which looks at its target anew each picture, so nothing adds up. */
  private tremble(passed: number): void {
    this.clock += passed;
    const t = this.clock, jolt = Math.max(0, 1 - (t - this.jolted) / JOLT_SECONDS);
    if (!this.shakes && !jolt) return;
    const sway = (rate: number, salt: number) => Math.sin(t * rate * Math.PI * 2 + salt) + 0.5 * Math.sin(t * rate * 2.3 * Math.PI * 2 + salt * 3);
    const held = SWAY * this.shakes, hit = SWAY * JOLT * jolt * jolt;
    this.camera.rotateY(held * sway(SWAYS, 1) + hit * sway(SWAYS * 20, 5));
    this.camera.rotateX(held * sway(SWAYS * 0.8, 2) + hit * sway(SWAYS * 23, 7));
    this.camera.rotateZ(held * 0.6 * sway(SWAYS * 0.7, 3));
    this.onWake(2);
  }

  private see(fov: number): void {
    if (Math.abs(fov - this.camera.fov) < 1e-3) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  private orbit(passed: number, now: number): void {
    this.orbited += passed;
    const round = (period: number) => Math.sin((this.orbited / period) * Math.PI * 2);
    const around = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    around.theta += (passed / ORBIT) * Math.PI * 2;
    const ease = Math.min(1, passed * 0.4);
    around.radius += (this.far * (0.6 + 0.28 * round(BREATH)) - around.radius) * ease;
    around.phi += (0.95 + 0.17 * round(NOD) - around.phi) * ease;
    around.makeSafe();
    const { figures } = this.filmed;
    let star = this.followed ?? this.star;
    if (this.followed === null && (star === null || !figures.has(star) || now - this.starSince > STAY * 1000)) {
      const busiest = [...figures].filter(([, figure]) => figure.jackling).reduce<[string, Figure] | null>((best, one) => (!best || one[1].busy > best[1].busy ? one : best), null);
      if (busiest && busiest[0] !== this.star) { this.star = busiest[0]; this.starSince = now; }
      star = this.star;
    }
    const filmed = star === null ? undefined : figures.get(star);
    if (filmed && !this.aim && this.followed === null) this.controls.target.add(filmed.group.position.clone().sub(this.controls.target).multiplyScalar(Math.min(1, passed * DRIFT)));
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(around));
    this.camera.position.y = Math.max(this.camera.position.y, this.filmed.groundFloor(this.camera.position));
    this.onWake(2);
  }
}
