// What happens for a moment on the stage and is gone: dust, a splash and a sparkle the picture
// implies, and what a stage's looks show of an effect: a burst, a link, rising words, what falls.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { el } from '../dom.ts';
import { painted, roundedBox } from './paint.ts';

/** `since`: on the stage's clock, as `at` is told the seconds passed since then. `lasts`: Infinity for one that is there until it is removed. */
export interface Passing { object: THREE.Object3D; since: number; lasts: number; at(seconds: number): void }

const MOST = 40;

interface Burst { count: number; size: number; spread: number; rise: number; fall: number; seconds: number; glows?: boolean }

function burst(point: THREE.Vector3, colour: THREE.ColorRepresentation, since: number, how: Burst): Passing {
  const object = new THREE.Group(), material = painted(colour, how.glows), geometry = roundedBox([how.size, how.size, how.size]);
  object.position.copy(point);
  const pieces = Array.from({ length: how.count }, (_, i) => {
    const turn = i / how.count * Math.PI * 2 + (i % 2) * 0.4, up = 0.3 + (i * 7 % 5) / 5;
    const piece = new THREE.Mesh(geometry, material);
    object.add(piece);
    return { piece, way: new THREE.Vector3(Math.cos(turn), up, Math.sin(turn)).normalize() };
  });
  return { object, since, lasts: how.seconds, at(seconds) {
    const part = seconds / how.seconds;
    for (const { piece, way } of pieces) {
      piece.position.copy(way).multiplyScalar(how.spread * Math.sqrt(part));
      piece.position.y += how.rise * part - how.fall * part * part;
      piece.scale.setScalar(1 - part);
      piece.rotation.set(part * 4, part * 3, 0);
    }
  } };
}

export const puff = (point: THREE.Vector3, colour: string, since: number) =>
  burst(point, new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.35), since, { count: 8, size: 3.5, spread: 0.6, rise: 0.25, fall: 0, seconds: 0.6 });

export const splash = (point: THREE.Vector3, since: number) =>
  burst(point, '#d8eef7', since, { count: 10, size: 2, spread: 0.45, rise: 1.6, fall: 1.6, seconds: 0.7 });

const GLOW = '#fff3b0';

export const sparkle = (point: THREE.Vector3, since: number, size = 1, colour = GLOW) =>
  burst(point, colour, since, { count: 12, size: 1.5 * size, spread: 0.75 * size, rise: 0.4 * size, fall: 0, seconds: 0.9, glows: true });

const LINKED = 0.9, RISES = 2.5;

export function link(from: THREE.Vector3, to: THREE.Vector3, since: number, colour = GLOW): Passing {
  const object = new THREE.Mesh(roundedBox([1, 1, 16], 0.3), painted(colour, true));
  object.position.copy(from).lerp(to, 0.5);
  object.lookAt(to);
  return { object, since, lasts: LINKED, at(seconds) {
    const left = 1 - seconds / LINKED;
    object.scale.set(left, left, Math.max(from.distanceTo(to), 0.01));
  } };
}

const DROP: [number, number, number] = [0.6, 3, 0.6], HIGH = 12, GOLDEN = 0.618034;

/** `many` drops at a time over a square `wide` around `middle`, falling `speed` a second; each in its own place. */
export function falls(middle: THREE.Vector3, wide: number, colour: string, many: number, speed: number, since: number): Passing {
  const object = new THREE.Group(), material = painted(colour), geometry = roundedBox(DROP, 0.2);
  object.position.copy(middle);
  const drops = Array.from({ length: Math.min(many, 400) }, (_, i) => {
    const drop = new THREE.Mesh(geometry, material);
    object.add(drop);
    return { drop, x: ((i * GOLDEN) % 1 - 0.5) * wide, z: ((i * GOLDEN * GOLDEN * 7) % 1 - 0.5) * wide, from: (i * 0.37) % 1 };
  });
  return { object, since, lasts: Infinity, at(seconds) {
    for (const { drop, x, z, from } of drops) drop.position.set(x, HIGH - ((from * HIGH + seconds * speed) % HIGH), z);
  } };
}

export function risingWords(point: THREE.Vector3, text: string, since: number): Passing {
  const object = new CSS2DObject(el('div', 'rising', text));
  object.center.set(0.5, 1);
  return { object, since, lasts: RISES, at(seconds) {
    const part = seconds / RISES;
    object.position.copy(point).setY(point.y + 0.4 + part);
    object.element.style.opacity = String(Math.round((1 - part * part) * 100) / 100);
  } };
}

export class Passings {
  readonly object = new THREE.Group();
  private going: Passing[] = [];

  get any(): boolean {
    return this.going.length > 0;
  }

  /** Whether another has room. */
  get room(): boolean {
    return this.going.length < MOST;
  }

  add(passing: Passing, clock: number): void {
    const passed = (clock - passing.since) / 1000;
    if (!this.room || passed >= passing.lasts) return;
    passing.at(passed);
    this.object.add(passing.object);
    this.going.push(passing);
  }

  remove(passing: Passing): void {
    this.object.remove(passing.object);
    this.going = this.going.filter(one => one !== passing);
  }

  clear(): void {
    this.object.clear();
    this.going = [];
  }

  at(clock: number): void {
    this.going = this.going.filter(passing => {
      const passed = (clock - passing.since) / 1000, goes = passed < passing.lasts;
      if (goes) passing.at(passed);
      else this.object.remove(passing.object);
      return goes;
    });
  }
}
