// Who is on the stage: jacklings, and what is drawn as one, as jacks; creatures from their shapes. A figure
// walks to where its thing is, and carries its speech bubble and the label at its feet; one that lies, lies still.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { JacklingLook } from '@jacklings/scene';
import { MOVES, holds, type Looks, type Move } from '@jacklings/looks';
import type { Position, ThingState } from '@jacklings/record';
import type { Above } from '../above.ts';
import { el } from '../dom.ts';
import { icon } from '../icons.ts';
import type { NamesShown } from '../names.ts';
import { along, partOf, type Bar, type Body, type Present } from '../staged.ts';
import { SITTING, jack, leftOf, type Gait, type Played } from './jack.ts';
import { tag } from './labels.ts';
import { furred } from './paint.ts';
import { PLAIN_CREATURE, Rig, held, shapeOf } from './rig.ts';
import { TALL, facing, laidDown, spot } from './space.ts';

const WALK = 3.5, WALK_MOST = 1.4;
const TURN = 10;
const SETTLE = 0.15, SITS_DOWN = 0.25;
const ABOVE_GROUND = 0.02;
const BUBBLE_LETTERS = 180;

const seedOf = (key: string): number => [...key].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 1000, 0);

/** A jackling has an id; a creature has none. */
type Shown = Body & Partial<Pick<Present, 'id'>>;

const standsAt = ([x, y, z]: Position): THREE.Vector3 => spot(x + 0.5, y + 0.5, z);

function courseOf({ route, since, arrives }: Shown, to: THREE.Vector3): Figure['course'] {
  if (!route || since === undefined || arrives === undefined) return () => ({ at: to, way: [] });
  return seconds => {
    const part = partOf(since, arrives, seconds);
    return part < 1 ? { at: standsAt(along(route, part)), way: route.slice(Math.floor(part * (route.length - 1)) + 1, -1).map(standsAt) } : { at: to, way: [] };
  };
}

/** Whether a circle of cells, as wide as `radius`, has the cell this far off its middle. The stage sees by the same rule. */
const inDisc = (dx: number, dy: number, radius: number): boolean => dx * dx + dy * dy <= radius * radius + radius;

function bar({ icon: shown, level, text }: Bar): HTMLElement {
  const fill = el('span', 'bar', el('span', 'fill')), has = el('span', 'has', icon(shown), fill);
  fill.style.setProperty('--level', String(level));
  has.title = text;
  has.setAttribute('aria-label', text);
  return has;
}

export interface Ground { of: object; at(x: number, y: number, z: number): number }

export interface Figure {
  number: number | undefined;
  jackling: boolean;
  figure: number | undefined;
  thing: ThingState;
  wears: string;
  group: THREE.Group;
  to: THREE.Vector3;
  /** The points of its route still ahead, before `to`. */
  way: THREE.Vector3[];
  route: string;
  /** Where the record has it at a second, and the points still ahead of it then. */
  course(seconds: number): { at: THREE.Vector3; way: THREE.Vector3[] };
  speed: number;
  faces: number | null;
  /** The cells it sees, laid on the ground. `sees`: what they were laid for. */
  sight: THREE.Mesh;
  sees: { at: Position; ring: number; ground: object } | null;
  above: CSS2DObject;
  feet: CSS2DObject;
  feetShows: string;
  busy: number;
  shows: string;
  act: string;
  jack: {
    mixer: THREE.AnimationMixer;
    actions: Record<Played, THREE.AnimationAction>;
    plays: Gait | Move;
    settles: number;
    sits: boolean;
    legs: number;
    /** How far its legs hang down as it sits, 0 (out in front of it) to 1. */
    hang: number;
    /** How far it sat down by now, 0 to 1. */
    down: number;
    carried: THREE.Group;
    carries: string;
    holds: boolean;
    wields: boolean;
    move: { name: Move; since: number; ate: boolean } | null;
  } | null;
  rig: Rig | null;
  own: THREE.Material | null;
}

export class Figures {
  readonly all = new Map<string, Figure>();
  jacklingLook: (number: number) => JacklingLook = () => { throw new Error('No scene.'); };
  private readonly scene: THREE.Scene;
  private figuresMade = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /** `jump`: not on from the moment before: each is where the record has it. `played`: played through from the moment before, so an act that began since is at its start. `ground`: how high it is at a cell for one at the height `z`, and `of`, another object once it changed. `seconds`: of the record, for those that arrive by a second. Gives the keys of those that are gone. */
  show(bodies: readonly Shown[], shapes: Looks['shapes'], aboves: Map<number, Above>, named: NamesShown['jacklings'], jump: boolean, clock: number, seconds: number, played: boolean, ground: Ground): string[] {
    const seen = new Set<string>();
    for (const body of bodies) {
      seen.add(body.key);
      const before = this.all.get(body.key);
      if (before && (before.number !== body.id || before.figure !== body.figure || before.wears !== JSON.stringify(body.worn))) this.leave(body.key);
      const fresh = !this.all.has(body.key), figure = this.all.get(body.key) ?? this.enter(body, shapes);
      figure.thing = body.thing;
      const sits = body.figure === undefined ? undefined : body.drawn.sits;
      const to = standsAt(body.at), route = JSON.stringify(body.route ?? null);
      to.y += sits ?? 0;
      const sets = jump || fresh, goes = sets || !to.equals(figure.to) || route !== figure.route;
      figure.to.copy(to);
      figure.faces = typeof body.thing.turn === 'number' ? facing(body.turn) : null;
      if (goes) {
        figure.route = route;
        figure.course = courseOf(body, figure.to);
        figure.way = (body.route ?? []).slice(1, -1).map(standsAt);
        if (sets) this.set(figure, seconds);
        const from = figure.group.position, left = body.arrives === undefined ? 0 : body.arrives - seconds;
        const far = [...figure.way, to].reduce((sum, point, at, all) => sum + point.distanceTo(at ? all[at - 1]! : from), 0);
        figure.speed = left > 0 ? Math.max(far / left, 0.01) : Math.max(WALK, far / WALK_MOST);
      }
      const ring = body.drawn.ring;
      figure.sight.visible = !body.dead && ring !== undefined;
      if (figure.sight.visible) this.laySight(figure, body.at, ring!, ground);
      const above = body.id === undefined ? undefined : aboves.get(body.id);
      const said = this.say(figure, above?.said, !!body.dead);
      const act = above?.act ? `${above.act.tool} ${above.act.number}` : '';
      const kind = body.holds?.worn;
      if (figure.jack) {
        const own = figure.jack, moves = above?.act?.moves;
        own.sits = sits !== undefined;
        if (sits !== undefined) own.hang = Math.min(1, sits / own.legs);
        if (jump || fresh) this.sitDown(own, own.sits ? 1 : 0);
        if (jump) own.move = null;
        if (moves && (jump || act !== figure.act)) own.move = { name: moves, since: clock - (played ? 0 : seconds - above!.act!.t) * 1000, ate: moves === 'eat' && !jump && own.holds && !kind };
        own.holds = !!kind;
        const tool = kind ? undefined : shapeOf(shapes, above?.act?.holds);
        own.wields = !!tool;
        own.carried.visible = !!kind || !!tool || !!own.move?.ate;
        const carries = kind ? `look ${kind.shape} ${kind.colour}` : tool ? `tool ${above!.act!.holds}` : '';
        if (carries && carries !== own.carries) {
          own.carries = carries;
          own.carried.clear();
          own.carried.add(kind ? held(shapeOf(shapes, kind.shape), kind.colour) : held(tool));
        }
      }
      figure.act = act;
      const called = named.get(body.id ?? NaN)?.called ?? [];
      const feetShows = JSON.stringify([above?.doing, body.drawn.bars, called]);
      if (feetShows !== figure.feetShows) {
        figure.feetShows = feetShows;
        figure.feet.element.replaceChildren(...(above?.doing ? [icon(above.doing)] : []), ...body.drawn.bars.map(bar),
          ...called.map(name => tag(name.text, name.by.map(number => this.jacklingLook(number).colour))));
      }
      figure.feet.visible = figure.feet.element.childElementCount > 0 && !body.dead;
      const shows = JSON.stringify([body.at, said, above?.doing, act, kind?.colour]);
      if (shows !== figure.shows) { figure.shows = shows; figure.busy = performance.now(); }
    }
    const gone = [...this.all.keys()].filter(key => !seen.has(key));
    for (const id of gone) this.leave(id);
    return gone;
  }

  clear(): void {
    for (const id of [...this.all.keys()]) this.leave(id);
  }

  /** Each is at once where the record has it at a second. */
  arrive(seconds: number): void {
    for (const figure of this.all.values()) this.set(figure, seconds);
  }

  private set(figure: Figure, seconds: number): void {
    const { at, way } = figure.course(seconds), next = way[0] ?? figure.to;
    figure.group.position.copy(at);
    figure.way = way;
    if (!at.equals(figure.to)) figure.group.rotation.y = Math.atan2(next.x - at.x, next.z - at.z);
    else if (figure.faces !== null) figure.group.rotation.y = figure.faces;
  }

  speaking(): HTMLElement[] {
    return [...this.all.values()].filter(figure => figure.above.visible).map(figure => figure.above.element);
  }

  step(staged: number, passed: number, clock: number, pace: number): boolean {
    let moves = false;
    for (const figure of this.all.values()) {
      while (figure.way.length && figure.group.position.distanceTo(figure.way[0]!) <= 0.03) figure.way.shift();
      const next = figure.way[0] ?? figure.to, left = figure.group.position.distanceTo(next), moving = left > 0.03;
      if (moving) {
        const toward = next.clone().sub(figure.group.position);
        if (Math.hypot(toward.x, toward.z) > 0.05) figure.group.rotation.y = Math.atan2(toward.x, toward.z);
        figure.group.position.add(toward.multiplyScalar(Math.min(1, figure.speed * staged / left)));
        moves = true;
      } else {
        figure.group.position.copy(figure.to);
        const turn = figure.faces === null ? 0 : Math.atan2(Math.sin(figure.faces - figure.group.rotation.y), Math.cos(figure.faces - figure.group.rotation.y));
        if (Math.abs(turn) > 0.01) {
          figure.group.rotation.y += Math.sign(turn) * Math.min(Math.abs(turn), TURN * staged);
          moves = true;
        }
      }
      if (figure.rig) {
        if (figure.rig.hops) figure.rig.object.position.y = moving ? figure.rig.hops * Math.abs(Math.sin(Math.PI * left)) : 0;
        if (figure.rig.alive && figure.rig.live(clock / 1000) && pace > 0) moves = true;
      }
      if (figure.jack && this.act(figure.jack, moving, staged, passed, clock, pace)) moves = true;
    }
    return moves;
  }

  private sitDown(own: NonNullable<Figure['jack']>, down: number): void {
    own.down = down;
    own.actions.sitting.setEffectiveWeight(down * (1 - own.hang));
    own.actions.hanging.setEffectiveWeight(down * own.hang);
  }

  private act(own: NonNullable<Figure['jack']>, moving: boolean, staged: number, passed: number, clock: number, pace: number): boolean {
    const move = own.move && own.actions[own.move.name], seconds = own.move ? (clock - own.move.since) / 1000 : 0;
    let moves = false;
    if (move && seconds >= move.getClip().duration) {
      own.move = null;
      own.carried.visible = own.holds || own.wields;
    }
    const laden = own.holds || own.wields, plays = own.move?.name ?? (laden ? (moving ? 'carrying' : 'holding') : moving ? 'walking' : 'standing');
    if (plays !== own.plays) {
      const settles = MOVES.some(name => name === plays || name === own.plays) ? SETTLE / Math.max(1, pace) : SETTLE;
      own.actions[own.plays].fadeOut(settles);
      own.actions[plays].reset().fadeIn(settles).play();
      own.plays = plays;
      own.settles = settles;
    }
    if (move && own.move) { move.time = seconds; moves = true; }
    const down = own.sits && !moving ? 1 : 0;
    if (own.down !== down) {
      this.sitDown(own, own.down < down ? Math.min(down, own.down + passed / SITS_DOWN) : Math.max(down, own.down - passed / SITS_DOWN));
      moves = true;
    }
    own.carried.parent!.scale.setScalar(move && own.move?.ate ? leftOf(seconds / move.getClip().duration) : 1);
    own.mixer.update(moving ? Math.min(staged, passed * 2) : passed);
    if (own.settles > 0) { own.settles -= passed; moves = true; }
    return moves;
  }

  private say(figure: Figure, words: Above['said'], dead: boolean): string {
    const box = figure.above.element, said = words ? JSON.stringify(words) : '', bubble = box.querySelector<HTMLElement>('.bubble');
    if (words && bubble?.dataset.said !== said) {
      const { text, loudness } = words;
      const made = el('div', `bubble${loudness === 'whisper' || loudness === 'shout' ? ` ${loudness}` : ''}`, text.length > BUBBLE_LETTERS ? `${text.slice(0, BUBBLE_LETTERS)}…` : text);
      made.dataset.said = said;
      made.dataset.order = String(++this.figuresMade);
      if (bubble) bubble.replaceWith(made);
      else box.prepend(made);
    } else if (!words) bubble?.remove();
    figure.above.visible = !!said && !dead;
    return said;
  }

  private enter(body: Shown, shapes: Looks['shapes']): Figure {
    const group = new THREE.Group(), kind = body.worn;
    const colour = new THREE.Color(body.figure !== undefined ? this.jacklingLook(body.figure).colour : kind.colour ?? '#ccc');
    let own: Figure['jack'] = null, rig: Rig | null = null, tall = TALL, material: THREE.Material | null = null;
    if (body.figure !== undefined) {
      const made = jack(this.jacklingLook(body.figure)), mixer = new THREE.AnimationMixer(made.object);
      const actions = Object.fromEntries(Object.entries(made.clips).map(([name, clip]) => [name, mixer.clipAction(clip)])) as NonNullable<Figure['jack']>['actions'];
      for (const move of MOVES) actions[move].timeScale = 0;
      actions.standing.play();
      for (const sits of SITTING) actions[sits].setEffectiveWeight(0).play();
      mixer.update(0);
      const carried = new THREE.Group();
      carried.visible = false;
      made.hold.add(carried);
      group.add(made.object);
      tall = made.tall;
      material = made.own;
      own = { mixer, actions, plays: 'standing', settles: 0, sits: false, legs: made.legs, hang: 0, down: 0, carried, carries: '', holds: false, wields: false, move: null };
    } else {
      rig = new Rig(shapeOf(shapes, kind.shape) ?? PLAIN_CREATURE, { colour, opacity: kind.opacity, paint: furred, seed: seedOf(body.key), holds: when => holds(when, this.all.get(body.key)?.thing ?? body.thing) });
      tall = rig.bounds().max.y;
      group.add(rig.object);
    }
    if (kind.lying) {
      laidDown(group.children[0]!);
      own = rig = null;
    }
    const above = new CSS2DObject(el('div', 'above')), feet = new CSS2DObject(el('div', 'feet'));
    above.position.y = tall + 0.75;
    above.center.set(0.5, 1);
    feet.center.set(0.5, -0.15);
    feet.visible = false;
    for (const label of [above, feet]) label.element.style.setProperty('--who', `#${colour.getHexString()}`);
    group.add(above, feet);
    const sight = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.16, depthWrite: false }));
    sight.visible = false;
    this.scene.add(group, sight);
    const figure: Figure = { number: body.id, jackling: body.id !== undefined, figure: body.figure, thing: body.thing, wears: JSON.stringify(body.worn), group, to: new THREE.Vector3(), way: [], route: '', course: courseOf(body, standsAt(body.at)), speed: WALK, faces: null, sight, sees: null, above, feet, feetShows: '',
                             busy: 0, shows: '', act: '', jack: own, rig, own: material };
    this.all.set(body.key, figure);
    return figure;
  }

  private leave(key: string): void {
    const figure = this.all.get(key);
    if (!figure) return;
    figure.above.element.remove();
    figure.feet.element.remove();
    this.scene.remove(figure.group, figure.sight);
    figure.own?.dispose();
    figure.sight.geometry.dispose();
    (figure.sight.material as THREE.Material).dispose();
    this.all.delete(key);
  }

  private laySight(figure: Figure, at: Position, ring: number, ground: Ground): void {
    const was = figure.sees;
    if (was && was.ring === ring && was.ground === ground.of && was.at.every((far, axis) => far === at[axis])) return;
    figure.sees = { at, ring, ground: ground.of };
    const [x, y, z] = at, corners: number[] = [];
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (!inDisc(dx, dy, ring)) continue;
        const high = ground.at(Math.floor(x) + dx, Math.floor(y) + dy, z) + ABOVE_GROUND;
        const [x0, x1, z0, z1] = [dx - 0.5, dx + 0.5, -dy - 0.5, -dy + 0.5];
        corners.push(x0, high, z0, x0, high, z1, x1, high, z1, x0, high, z0, x1, high, z1, x1, high, z0);
      }
    }
    figure.sight.geometry.dispose();
    figure.sight.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    figure.sight.position.copy(standsAt([x, y, 0]));
  }
}
