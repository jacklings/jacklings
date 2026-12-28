// How a jackling looks on the stage: a small jack with glasses and a hat, drawn from its look
// (format's Look), and how it moves. A jack looks along +z and stands on y = 0.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { JacklingLook as Look } from '@jacklings/scene';
import type { Move } from '@jacklings/looks';
import type { Triple } from '@jacklings/looks';
import { geometry, matt } from './paint.ts';

const TURN = Math.PI * 2, FLAT: Triple = [Math.PI / 2, 0, 0];
const SCALE = 0.82;
/** How far a shoe reaches back from its leg: what one who sits rests on, its legs out. */
const HEEL = 0.11;
/** How far before the middle of a seat one sits: at its edge, so that its legs hang down in front of it. */
const EDGE = 0.17;

const box = (wide: number, high: number, deep: number, round: number) => geometry(`jack box ${[wide, high, deep, round]}`, () => new RoundedBoxGeometry(wide, high, deep, 3, round));
const ball = (radius: number) => geometry(`ball ${radius}`, () => new THREE.SphereGeometry(radius, 24, 16));
const dome = (radius: number) => geometry(`dome ${radius}`, () => new THREE.SphereGeometry(radius, 24, 10, 0, TURN, 0, Math.PI / 2));
const rod = (top: number, bottom: number, high: number) => geometry(`rod ${[top, bottom, high]}`, () => new THREE.CylinderGeometry(top, bottom, high, 24));
const cone = (radius: number, high: number) => geometry(`cone ${[radius, high]}`, () => new THREE.ConeGeometry(radius, high, 24));
const pill = (radius: number, long: number) => geometry(`pill ${[radius, long]}`, () => new THREE.CapsuleGeometry(radius, long, 5, 16));
const ring = (radius: number, thick: number) => geometry(`ring ${[radius, thick]}`, () => new THREE.TorusGeometry(radius, thick, 8, 28));

interface Colours { main: THREE.Material; dark: THREE.Material; light: THREE.Material; lit: THREE.Material }
const DARK = matt(0x2b3038), LIGHT = matt(0xf4efe4), LIT = matt(0xffffff, { emissive: 0xdffbff });

function joint(name: string, parent: THREE.Object3D, at: Triple, turn: Triple = [0, 0, 0]): THREE.Group {
  const made = new THREE.Group();
  made.name = name;
  made.position.set(...at);
  made.rotation.set(...turn);
  parent.add(made);
  return made;
}
function part(parent: THREE.Object3D, shaped: THREE.BufferGeometry, colour: THREE.Material, at: Triple = [0, 0, 0], turn: Triple = [0, 0, 0], scale: Triple = [1, 1, 1]): void {
  const mesh = new THREE.Mesh(shaped, colour);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  mesh.scale.set(...scale);
  parent.add(mesh);
}
const SIDES = [['L', 1], ['R', -1]] as const;

interface Body { hip: number; neck: number; arms: Triple; legs: number; thick?: number; draw(body: THREE.Object3D, paint: Colours): void }

const BODIES = {
  coat: { hip: 0.3, neck: 0.8, arms: [0.27, 0.74, 0.28], legs: 0.13, draw(body, paint) {
    part(body, rod(0.2, 0.33, 0.5), paint.main, [0, 0.25, 0]);
    part(body, ring(0.285, 0.03), paint.dark, [0, 0.17, 0], FLAT);
    part(body, box(0.1, 0.09, 0.04, 0.015), paint.light, [0, 0.17, 0.3]);
  } },
  barrel: { hip: 0.3, neck: 0.86, arms: [0.36, 0.78, 0.25], legs: 0.14, draw(body, paint) {
    part(body, ball(0.31), paint.main, [0, 0.3, 0], [0, 0, 0], [1, 0.98, 0.95]);
    part(body, ring(0.3, 0.03), paint.dark, [0, 0.27, 0], FLAT, [1, 0.95, 1]);
    part(body, box(0.1, 0.09, 0.04, 0.015), paint.light, [0, 0.27, 0.295]);
  } },
  slim: { hip: 0.42, neck: 1.0, arms: [0.25, 0.9, 0.05], legs: 0.09, draw(body, paint) {
    part(body, pill(0.16, 0.28), paint.main, [0, 0.3, 0]);
    part(body, ring(0.11, 0.05), paint.dark, [0, 0.56, 0], FLAT);
    part(body, box(0.09, 0.2, 0.04, 0.018), paint.dark, [0.07, 0.44, 0.15], [0.1, 0, -0.12]);
  } },
  block: { hip: 0.34, neck: 0.85, arms: [0.345, 0.78, 0], legs: 0.14, draw(body, paint) {
    part(body, box(0.52, 0.5, 0.38, 0.1), paint.main, [0, 0.26, 0]);
    part(body, box(0.32, 0.32, 0.04, 0.02), paint.light, [0, 0.21, 0.19]);
    part(body, box(0.14, 0.1, 0.03, 0.012), paint.dark, [0, 0.16, 0.205]);
  } },
  trousers: { hip: 0.56, neck: 0.9, arms: [0.31, 0.84, 0.1], legs: 0.11, thick: 0.085, draw(body, paint) {
    part(body, rod(0.2, 0.23, 0.34), paint.main, [0, 0.17, 0]);
    part(body, ring(0.228, 0.028), paint.dark, [0, 0.03, 0], FLAT);
    part(body, box(0.09, 0.08, 0.04, 0.015), paint.light, [0, 0.03, 0.24]);
    for (const [, x] of SIDES) part(body, ball(0.028), paint.light, [x * 0.07, 0.2, 0.205]);
  } },
} satisfies Record<Look['body'], Body>;

interface Head { eyes: Triple; strap?: [number, number]; hat: [number, number]; draw(head: THREE.Object3D, paint: Colours): void }

const HEADS = {
  round: { eyes: [0.105, 0.26, 0.245], strap: [0.268, 0.268], hat: [0.4, 0.265], draw: (head, paint) => part(head, ball(0.27), paint.light, [0, 0.24, 0]) },
  tall: { eyes: [0.095, 0.33, 0.19], strap: [0.2, 0.2], hat: [0.47, 0.2], draw: (head, paint) => part(head, pill(0.2, 0.2), paint.light, [0, 0.29, 0]) },
  wide: { eyes: [0.135, 0.22, 0.255], strap: [0.336, 0.268], hat: [0.32, 0.3], draw: (head, paint) => part(head, ball(0.27), paint.light, [0, 0.2, 0], [0, 0, 0], [1.25, 0.8, 1]) },
  block: { eyes: [0.12, 0.23, 0.215], hat: [0.39, 0.27], draw(head, paint) {
    part(head, box(0.52, 0.44, 0.44, 0.12), paint.light, [0, 0.21, 0]);
    part(head, box(0.535, 0.045, 0.48, 0.02), paint.dark, [0, 0.23, 0]);
  } },
} satisfies Record<Look['head'], Head>;

type Glasses = (head: THREE.Object3D, eye: THREE.Object3D, paint: Colours, x: number, far: number) => void;

const pilot = (size: number) => Array.from({ length: 32 }, (_, step) => {
  const cos = Math.cos(step / 32 * TURN), sin = Math.sin(step / 32 * TURN), low = Math.max(0, -sin);
  return new THREE.Vector2((0.115 * cos * (1 - 0.3 * low) + 0.025 * low) * size, (sin > 0 ? 0.085 : 0.12) * sin * size);
});
const pilotFrame = () => geometry('pilot frame', () => {
  const frame = new THREE.Shape(pilot(1));
  frame.holes.push(new THREE.Path(pilot(0.78)));
  return new THREE.ExtrudeGeometry(frame, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015);
});
const pilotGlass = () => geometry('pilot glass', () => new THREE.ShapeGeometry(new THREE.Shape(pilot(0.8))));

const GLASSES = {
  round(head, eye, paint) {
    part(head, ring(0.085, 0.024), paint.dark, eye.position.toArray());
    part(eye, rod(0.078, 0.078, 0.02), paint.lit, [0, 0, 0], FLAT);
  },
  rectangle(head, eye, paint) {
    part(head, box(0.2, 0.15, 0.035, 0.035), paint.dark, eye.position.toArray());
    part(eye, box(0.145, 0.1, 0.04, 0.02), paint.lit, [0, 0, 0.003]);
  },
  pilot(head, eye, paint, x, far) {
    part(head, pilotFrame(), paint.dark, eye.position.toArray(), [0, 0, 0], [x, 1, 1]);
    part(eye, pilotGlass(), paint.lit, [0, 0, 0.005], [0, 0, 0], [x, 1, 1]);
    if (x > 0) for (const high of [0.062, 0.02]) part(head, box(Math.max(0.02, far * 2 - 0.17), 0.018, 0.02, 0.008), paint.dark, [0, eye.position.y + high, eye.position.z]);
  },
} satisfies Record<NonNullable<Look['glasses']>, Glasses>;

type Hat = (head: THREE.Object3D, paint: Colours, y: number, r: number) => void;

const HATS = {
  pointed(head, paint, y, r) {
    part(head, rod(r + 0.105, r + 0.105, 0.035), paint.main, [0, y, 0], [-0.12, 0, 0]);
    part(head, cone(r, 0.6), paint.main, [0, y + 0.29, -0.035], [-0.12, 0, 0]);
    part(head, ball(0.05), paint.light, [0, y + 0.59, -0.07]);
  },
  crooked(head, paint, y, r) {
    part(head, rod(r + 0.105, r + 0.105, 0.035), paint.main, [0, y, 0], [-0.12, 0, 0]);
    part(head, rod(r * 0.62, r, 0.24), paint.main, [0, y + 0.13, 0]);
    const bend = joint('Hat', head, [0, y + 0.25, 0], [-0.15, 0, 0.3]);
    part(bend, ball(r * 0.62), paint.main);
    part(bend, rod(r * 0.3, r * 0.62, 0.22), paint.main, [0, 0.11, 0]);
    const tip = joint('Tip', bend, [0, 0.215, 0], [0, 0, 0.5]);
    part(tip, ball(r * 0.3), paint.main);
    part(tip, cone(r * 0.3, 0.2), paint.main, [0, 0.1, 0]);
  },
  top(head, paint, y, r) {
    part(head, rod(r + 0.09, r + 0.09, 0.03), paint.main, [0, y, 0]);
    part(head, rod(r * 0.84, r * 0.78, 0.36), paint.main, [0, y + 0.19, 0]);
    part(head, rod(r * 0.8, r * 0.8, 0.07), paint.dark, [0, y + 0.05, 0]);
  },
  cap(head, paint, y, r) {
    part(head, ball(1), paint.main, [0, y + 0.01, 0.01], [0, 0, 0], [r + 0.02, 0.12, r + 0.04]);
    part(head, rod(0.18, 0.18, 0.025), paint.main, [0, y - 0.03, r * 0.8 + 0.07], [0.18, 0, 0], [1, 1, 0.8]);
    part(head, ball(0.028), paint.light, [0, y + 0.125, 0.01]);
  },
  beanie(head, paint, y, r) {
    part(head, dome(r + 0.02), paint.main, [0, y - 0.02, 0]);
    part(head, rod(r + 0.035, r + 0.035, 0.07), paint.dark, [0, y + 0.01, 0]);
    part(head, ball(0.07), paint.light, [0, y + 0.02 + r, 0]);
  },
  brim(head, paint, y, r) {
    part(head, rod(r + 0.2, r + 0.22, 0.03), paint.main, [0, y - 0.02, 0], [-0.06, 0, 0]);
    part(head, rod(r * 0.78, r * 0.95, 0.18), paint.main, [0, y + 0.07, 0]);
    part(head, rod(r * 0.94, r * 0.96, 0.05), paint.dark, [0, y + 0.01, 0]);
  },
} satisfies Record<NonNullable<Look['hat']>, Hat>;

interface Moved { turn?: (over: number) => Triple; off?: (over: number) => Triple; size?: (over: number) => Triple }

function clip(name: string, seconds: number, jack: THREE.Object3D, moves: Record<string, Moved>): THREE.AnimationClip {
  const STEPS = 24, times = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS * seconds);
  const sampled = (made: (over: number) => number[]) => times.flatMap((_, step) => made(step % STEPS / STEPS));
  const euler = new THREE.Euler(), turned = new THREE.Quaternion();
  const tracks: THREE.KeyframeTrack[] = [];
  for (const [who, { turn, off, size }] of Object.entries(moves)) {
    const moved = jack.getObjectByName(who);
    if (!moved) continue;
    const rest = moved.quaternion.clone(), place = moved.position.toArray();
    if (turn) tracks.push(new THREE.QuaternionKeyframeTrack(`${who}.quaternion`, times, sampled(over => turned.setFromEuler(euler.set(...turn(over))).premultiply(rest).toArray())));
    if (off) tracks.push(new THREE.VectorKeyframeTrack(`${who}.position`, times, sampled(over => off(over).map((far, axis) => place[axis]! + far))));
    if (size) tracks.push(new THREE.VectorKeyframeTrack(`${who}.scale`, times, sampled(size)));
  }
  return new THREE.AnimationClip(name, seconds, tracks);
}

const swing = (over: number) => Math.sin(over * TURN);
const blink = (over: number): Triple => [1, over > 0.86 && over < 0.92 ? 0.1 : 1, 1];
const eachSide = (made: (side: 'L' | 'R', x: number) => [string, Moved][]) => Object.fromEntries(SIDES.flatMap(([side, x]) => made(side, x)));
const rise = (over: number) => Math.sin(over * Math.PI);
const stay = (over: number) => Math.min(1, over * 6, (1 - over) * 6);
function through(keys: [number, number][]): (over: number) => number {
  return over => {
    const next = Math.max(1, keys.findIndex(([when]) => when >= over)), [from, start] = keys[next - 1]!, [to, end] = keys[next]!;
    const along = Math.min(1, Math.max(0, (over - from) / (to - from)));
    return start + (end - start) * along * along * (3 - 2 * along);
  };
}
const out = (x: number, much = 1): Triple => [-1.3 * much, 0, -x * 0.3 * much];

export const GAITS = ['standing', 'walking', 'holding', 'carrying'] as const;
export type Gait = typeof GAITS[number];
/** Of its legs alone, beside any gait or move but walking: its arms and head go on as they do. `sitting`: its legs out, as on the
 *  ground; `hanging`: its legs down, as on a seat as high as they are long. A lower one is between the two. */
export const SITTING = ['sitting', 'hanging'] as const;
export type Played = Gait | Move | typeof SITTING[number];

const CHEWS = 5;
export const leftOf = (over: number) => Math.max(0, 1 - Math.floor(over * CHEWS) / (CHEWS - 1));

const THROWN = {
  arm: through([[0, 0], [0.15, -3.6], [0.35, -1.1], [1, 0]]),
  twist: through([[0, 0], [0.15, -0.35], [0.35, 0.3], [1, 0]]),
  lean: through([[0, 0], [0.15, -0.1], [0.35, 0.2], [1, 0]]),
};

/** `hip`: how high its legs begin; `thick`: how thick they are, from their middle. */
function clips(jack: THREE.Object3D, mouth: Triple, hip: number, thick: number): Record<Played, THREE.AnimationClip> {
  const stands = (name: Gait, holds: boolean) => clip(name, 3, jack, {
    Body: { off: over => [0, 0.012 * swing(over), 0] },
    Head: { turn: over => [0.02 * swing(over * 2), 0, 0.035 * swing(over)] },
    Hat: { turn: over => [0, 0, 0.04 * swing(over)] }, Tip: { turn: over => [0, 0, 0.08 * swing(over + 0.2)] },
    EyeL: { size: blink }, EyeR: { size: blink },
    ...eachSide((side, x) => [[`Arm${side}`, { turn: over => (holds ? out(x, 1 + 0.02 * swing(over)) : [0, 0, x * 0.05 * (1 + swing(over))]) }]]),
  });
  const walks = (name: Gait, holds: boolean) => clip(name, 0.72, jack, {
    Body: { off: over => [0, 0.03 * Math.abs(swing(over)), 0], turn: over => [0.05, 0, 0.05 * swing(over)] },
    Head: { turn: over => [0, 0, -0.04 * swing(over)] },
    Hat: { turn: over => [0, 0, 0.09 * swing(over)] }, Tip: { turn: over => [0, 0, 0.18 * swing(over + 0.15)] },
    ...holds && { Hold: { off: (over: number): Triple => [0, 0.02 * Math.abs(swing(over)), 0] } },
    ...eachSide((side, x) => [
      [`Leg${side}`, { turn: over => [x * 0.7 * swing(over), 0, 0] }],
      [`Arm${side}`, { turn: over => (holds ? out(x, 1 + 0.05 * Math.abs(swing(over))) : [-x * 0.65 * swing(over), 0, 0]) }],
    ]),
  });
  const sits = (name: typeof SITTING[number], off: Triple, legs: number) => clip(name, 1, jack, {
    Jack: { off: () => off },
    ...eachSide((side, x) => [[`Leg${side}`, { turn: () => [legs, 0, x * 0.12] }]]),
  });
  return {
    standing: stands('standing', false), walking: walks('walking', false), holding: stands('holding', true), carrying: walks('carrying', true),
    sitting: sits('sitting', [0, (HEEL - hip) * SCALE, 0], -1.5),
    hanging: sits('hanging', [0, (thick - hip) * SCALE, EDGE], -0.4),
    jump: clip('jump', 0.55, jack, {
      Jack: { off: over => [0, 0.9 * rise(over), 0] },
      Body: { turn: over => [-0.12 * rise(over), 0, 0] }, Head: { turn: over => [-0.1 * rise(over), 0, 0] },
      Tip: { turn: over => [0, 0, 0.3 * swing(over)] },
      ...eachSide((side, x) => [
        [`Arm${side}`, { turn: over => [0, 0, x * 2.3 * rise(over)] }],
        [`Leg${side}`, { turn: over => [0.55 * rise(over), 0, x * 0.2 * rise(over)] }],
      ]),
    }),
    push: clip('push', 0.4, jack, {
      Jack: { off: over => [0, 0, 0.35 * rise(over)] },
      Body: { turn: over => [0.3 * rise(over), 0, 0] }, Head: { turn: over => [-0.18 * rise(over), 0, 0] },
      ...eachSide((side, x) => [
        [`Arm${side}`, { turn: over => out(x, 1.4 * rise(over)) }],
        [`Leg${side}`, { turn: over => [x * 0.35 * rise(over), 0, 0] }],
      ]),
    }),
    throw: clip('throw', 0.5, jack, {
      Body: { turn: over => [THROWN.lean(over), THROWN.twist(over), 0] },
      ArmR: { turn: over => [THROWN.arm(over), 0, 0] },
      ArmL: { turn: over => [0, 0, 0.5 * rise(over)] },
      Tip: { turn: over => [0, 0, 0.25 * swing(over)] },
    }),
    eat: clip('eat', 1.5, jack, {
      Head: { turn: over => [0.1 * stay(over) * (1 + swing(over * CHEWS)), 0, 0] },
      Hold: { off: over => mouth.map(far => far * stay(over)) as Triple },
      ...eachSide((side, x) => [[`Arm${side}`, { turn: over => [-2.15 * stay(over), 0, -x * 0.5 * stay(over)] }]]),
    }),
  };
}

/** `legs`: how long they are. */
export interface Jack { object: THREE.Group; tall: number; legs: number; hold: THREE.Object3D; clips: Record<Played, THREE.AnimationClip>; own: THREE.Material }

export function jack(look: Look): Jack {
  const paint: Colours = { main: matt(look.colour), dark: DARK, light: LIGHT, lit: LIT };
  const { hip, neck, arms: [armX, armY, lean], legs, thick = 0.07, draw: drawBody }: Body = BODIES[look.body];
  const { eyes: [eyeX, eyeY, eyeZ], strap, hat: [hatY, hatWide], draw: drawHead }: Head = HEADS[look.head];
  const object = new THREE.Group();
  object.name = 'Jack';
  const body = joint('Body', object, [0, hip, 0]);
  drawBody(body, paint);
  const head = joint('Head', body, [0, neck - hip, 0]);
  drawHead(head, paint);
  if (strap) part(head, ring(1, 0.082), paint.dark, [0, eyeY, 0], FLAT, [strap[0], strap[1], 0.27]);
  if (look.hat) HATS[look.hat](head, paint, hatY, hatWide);
  const holdAt: Triple = [0, armY - hip - 0.16, 0.42], hold = joint('Hold', body, holdAt);
  for (const [side, x] of SIDES) {
    if (look.glasses) GLASSES[look.glasses](head, joint(`Eye${side}`, head, [x * eyeX, eyeY, eyeZ]), paint, x, eyeX);
    const arm = joint(`Arm${side}`, body, [x * armX, armY - hip, 0]), out = x * Math.sin(lean), down = -Math.cos(lean);
    part(arm, pill(0.06, 0.2), paint.dark, [out * 0.15, down * 0.15, 0], [0, 0, x * lean]);
    part(arm, ball(0.095), paint.main, [out * 0.34, down * 0.34, 0]);
    const leg = joint(`Leg${side}`, object, [x * legs, hip, 0]);
    part(leg, rod(thick, thick, hip - 0.1), paint.dark, [0, -(hip - 0.1) / 2, 0]);
    part(leg, box(0.19, 0.12, 0.29, 0.05), paint.main, [0, -(hip - 0.06), 0.04]);
  }
  object.scale.setScalar(SCALE);
  object.updateMatrixWorld(true);
  const mouth: Triple = [0, neck - hip + eyeY - 0.13 - holdAt[1], eyeZ + 0.12 - holdAt[2]];
  return { object, hold, own: paint.main, tall: new THREE.Box3().setFromObject(object).max.y, legs: hip * SCALE, clips: clips(object, mouth, hip, thick) };
}
