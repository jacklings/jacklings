// Where things are on the stage, in three.js: a place of the stage (x, y, z) is the point
// (x, z, -y), so z is up and y is north. And the light it all stands in.

import * as THREE from 'three';

export const SIXTEENTH = 1 / 16;

export const spot = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, z, -y);

export type Cell = readonly [x: number, y: number, z: number, ...more: unknown[]];
export const middleOf = ([x, y, z]: Cell): THREE.Vector3 => spot(x + 0.5, y + 0.5, z + 0.5);

const DEGREE = Math.PI / 180;

/** Which way a shape looks, which looks along +z: `turn` in degrees from north toward east. */
export const facing = (turn: number): number => Math.PI - turn * DEGREE;

/** Where a side of a shape (`SIDES`, as in its own axes: east +x, north -z) is on the stage, turned as its parts are by the thing's `turn`. */
export function turnedSide([dx, dy]: readonly [number, number], turn: number): [dx: number, dy: number] {
  const side = new THREE.Vector3(dx, 0, -dy).applyAxisAngle(new THREE.Vector3(0, 1, 0), facing(turn));
  return [Math.round(side.x) || 0, Math.round(-side.z) || 0];
}

/** Turned and leaning as a thing's `turn` and `tilt` say. */
export function orient(object: THREE.Object3D, turn = 0, tilt = 0): void {
  object.rotation.set(tilt * DEGREE, facing(turn), 0, 'YXZ');
}

/** On its side, its lowest point where it was. */
export function laidDown(object: THREE.Object3D): void {
  object.rotation.z = Math.PI / 2;
  object.position.y -= new THREE.Box3().setFromObject(object).min.y;
}

export const SEA = -0.3;
export const TALL = 1.45;

const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
export const COLOURS = dark ? { sky: 0x10161b, water: 0x1d4257 } : { sky: 0xdbe9f0, water: 0x7fb4cc };

export function daylight(): THREE.Light[] {
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 14, 9);
  return [new THREE.HemisphereLight(0xffffff, 0x556070, 1.5), sun];
}
