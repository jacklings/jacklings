// What things on the stage are made of: geometries and materials, each made once and shared, so none
// is ever freed; and the colour of a shape's part on a thing of a colour.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Part, Triple } from '@jacklings/looks';
import { SIXTEENTH } from './space.ts';

const geometries = new Map<string, THREE.BufferGeometry>();
export function geometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let made = geometries.get(key);
  if (!made) geometries.set(key, made = make());
  return made;
}

export const roundedBox = ([wide, high, deep]: Triple, round = Math.min(wide, high, deep) / 5): THREE.BufferGeometry =>
  geometry(`box ${[wide, high, deep, round]}`, () => new RoundedBoxGeometry(wide * SIXTEENTH, high * SIXTEENTH, deep * SIXTEENTH, 2, round * SIXTEENTH));

const once = <Made>(make: (colour: THREE.Color, glows: boolean, opacity: number) => Made) => {
  const made = new Map<string, Made>();
  return (colour: THREE.ColorRepresentation, glows = false, opacity = 1): Made => {
    const of = new THREE.Color(colour), key = `${of.getHexString()} ${glows} ${opacity}`;
    return made.get(key) ?? made.set(key, make(of, glows, opacity)).get(key)!;
  };
};

export type Paint = (colour: THREE.ColorRepresentation, glows?: boolean, opacity?: number) => THREE.Material;

const seeThrough = (opacity: number) => (opacity < 1 ? { transparent: true, opacity, depthWrite: false } : {});
const glowing = (colour: THREE.Color, opacity: number) => new THREE.MeshBasicMaterial({ color: colour, ...seeThrough(opacity) });

export const matt = (color: THREE.ColorRepresentation, more: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...more });

export const painted: Paint = once((colour, glows, opacity) => (glows ? glowing(colour, opacity) : new THREE.MeshLambertMaterial({ color: colour, ...seeThrough(opacity) })));
export const furred: Paint = once((colour, glows, opacity) => (glows ? glowing(colour, opacity) : matt(colour, seeThrough(opacity))));
export const hazy = once(colour => new THREE.MeshLambertMaterial({ color: colour, transparent: true, opacity: 0.55, depthWrite: false }));

const WHITE = new THREE.Color('#ffffff');

/** Lighter is mixed with white, darker is less of the colour. */
export function tint(part: Part, base: THREE.ColorRepresentation, into = new THREE.Color()): THREE.Color {
  into.set(part.colour ?? base);
  const light = part.light ?? 0;
  return light < 0 ? into.multiplyScalar(1 + light) : into.lerp(WHITE, light);
}
