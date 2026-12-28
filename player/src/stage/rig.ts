// A shape as a thing of three.js that can move: its boxes on its joints, the smoke and the bees it
// gives, what it does by itself, and its parts shown while their When holds. (Blocks that stand
// still are drawn all at once: see blocks.ts.)

import * as THREE from 'three';
import { box, shape, type Gives, type Shape, type Motion, type Part, type When } from '@jacklings/looks';
import { AWAY, BEE, SMOKE, beatOf, beeAt, posed, puffAt, type Holds, type Kept, type Pose } from './motions.ts';
import { hazy, painted, roundedBox, tint, type Paint } from './paint.ts';
import { SIXTEENTH } from './space.ts';

export const PLAIN_ITEM = shape([box([5, 5, 5])]);
export const PLAIN_CREATURE = shape([box([7.2, 6.4, 9.6], [0, 3.2, 0], { round: 0 })]);
const NO_COLOUR = '#cccccc';

export const shapeOf = (shapes: Record<string, Shape>, name: string | undefined): Shape | undefined =>
  (name !== undefined && Object.hasOwn(shapes, name) ? shapes[name] : undefined);

interface Given { gives: Gives; things: THREE.Object3D[] }

function given(gives: Gives): Given {
  const things = Array.from({ length: gives.many }, () => {
    if (gives.gives === 'smoke') return new THREE.Mesh(roundedBox(SMOKE.size, SMOKE.round), hazy(gives.colour ?? SMOKE.colour));
    const bee = new THREE.Group();
    bee.add(new THREE.Mesh(roundedBox(BEE.body, 0.4), painted(gives.colour ?? BEE.colour)), new THREE.Mesh(roundedBox(BEE.band, 0.1), painted(BEE.stripe)));
    return bee;
  });
  return { gives, things };
}

export interface Worn {
  colour?: THREE.ColorRepresentation;
  opacity?: number;
  paint?: Paint;
  seed?: number;
  /** Which parts it has; all, else. */
  has?: (part: Part) => boolean;
  holds?: Holds;
}

const never: Holds = () => false;

export class Rig {
  readonly object = new THREE.Group();
  readonly hops: number;
  private readonly joints = new Map<string, { group: THREE.Group; rest: THREE.Vector3 }>();
  private readonly given: Given[];
  private readonly gifts = new THREE.Group();
  private readonly motions: readonly Motion[];
  private readonly shown: { when: When; thing: THREE.Object3D }[] = [];
  private readonly kept: Kept = { held: [] };
  private readonly seed: number;
  private readonly holds: Holds;

  constructor(look: Shape, { colour, opacity = 1, paint = painted, seed = 0, has = () => true, holds = never }: Worn = {}) {
    const base = colour ?? look.colour ?? NO_COLOUR, tinted = new THREE.Color();
    this.seed = seed;
    this.holds = holds;
    for (const [name, joint] of Object.entries(look.joints ?? {})) {
      const group = new THREE.Group();
      group.name = name;
      group.position.set(...joint.at).multiplyScalar(SIXTEENTH);
      this.joints.set(name, { group, rest: group.position.clone() });
    }
    for (const [name, joint] of Object.entries(look.joints ?? {})) (this.joints.get(joint.on ?? '')?.group ?? this.object).add(this.joints.get(name)!.group);
    for (const part of look.parts) {
      if (!has(part)) continue;
      const mesh = new THREE.Mesh(roundedBox(part.size, part.round), paint(tint(part, base, tinted), !!part.glows, opacity));
      mesh.position.set(...part.at).multiplyScalar(SIXTEENTH);
      (this.joints.get(part.joint ?? '')?.group ?? this.object).add(mesh);
      if (part.when) this.shown.push({ when: part.when, thing: mesh });
    }
    this.motions = look.motions ?? [];
    this.given = (look.gives ?? []).map(given);
    for (const { things } of this.given) this.gifts.add(...things);
    this.object.add(this.gifts);
    this.hops = (look.walks?.hops ?? 0) * SIXTEENTH;
    this.live(0);
  }

  get empty(): boolean {
    return !this.object.getObjectByProperty('isMesh', true);
  }

  bounds(): THREE.Box3 {
    this.object.remove(this.gifts);
    const box = new THREE.Box3().setFromObject(this.object);
    this.object.add(this.gifts);
    return box;
  }

  get alive(): boolean {
    return this.motions.length > 0 || this.given.length > 0 || this.shown.length > 0;
  }

  live(seconds: number): boolean {
    const { joints, moving } = posed(this.motions, { seconds, beat: beatOf(this.seed), holds: this.holds }, this.kept);
    for (const [name, pose] of joints) {
      const joint = this.joints.get(name);
      if (!joint) continue;
      joint.group.position.set(...pose.shift).add(joint.rest);
      joint.group.rotation.set(...pose.turn);
      joint.group.scale.set(...pose.size);
    }
    const holds = (when: When) => ('away' in when ? away(joints.get(when.away)) : this.holds(when));
    for (const { when, thing } of this.shown) thing.visible = holds(when);
    let gives = false;
    for (const { gives: what, things } of this.given) {
      const on = !what.when || holds(what.when);
      gives ||= on;
      things.forEach((thing, which) => {
        thing.visible = on;
        if (!on) return;
        if (what.gives === 'smoke') {
          const puff = puffAt(which, things.length, seconds, this.seed);
          thing.position.set(...puff.at).add(new THREE.Vector3(...what.from)).multiplyScalar(SIXTEENTH);
          thing.scale.setScalar(puff.size);
        } else {
          const bee = beeAt(which, seconds, this.seed);
          thing.position.set(...bee.at).add(new THREE.Vector3(...what.from)).multiplyScalar(SIXTEENTH);
          thing.rotation.y = bee.turn;
        }
      });
    }
    return moving || gives;
  }
}

const away = (pose: Pose | undefined): boolean => !!pose && Math.hypot(...pose.shift) > AWAY;

export const held = (look: Shape | undefined, colour?: string): THREE.Group => new Rig(look ?? PLAIN_ITEM, { colour }).object;

/** On the ground: its lowest part where it lies. */
export function lying(look: Shape | undefined, worn: Worn = {}): { object: THREE.Group; rig: Rig } {
  const rig = new Rig(look ?? PLAIN_ITEM, worn), made = new THREE.Group();
  rig.object.position.y = -rig.bounds().min.y;
  made.add(rig.object);
  return { object: made, rig };
}
