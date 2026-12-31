// Growth gives way to what lies in it, so that whoever watches sees it: around a cell where something lies, a nest,
// it is pressed flat, away from the middle, and beside that it leans away, the less the further off.

import * as THREE from 'three';
import type { Position } from '@jacklings/record';
import { SIXTEENTH, middleOf } from './space.ts';

/** How far from a nest growth still leans, in cells: less than one, so only the cells beside it change. */
const REACH = 0.95;
const FLAT = THREE.MathUtils.degToRad(84), BESIDE = THREE.MathUtils.degToRad(76);
/** How high a cube of growth is where something lies in it. */
export const PRESSED = SIXTEENTH;

const away = new THREE.Vector3(), one = new THREE.Vector3(), axis = new THREE.Vector3(), foot = new THREE.Vector3();
const turned = new THREE.Matrix4(), moved = new THREE.Matrix4();

/** Leans what is placed by `matrix` about its foot, on the floor of its cell, away from the nests around it. */
export function part(matrix: THREE.Matrix4, floor: number, nests: readonly Position[]): THREE.Matrix4 {
  foot.setFromMatrixPosition(matrix).setY(floor);
  away.set(0, 0, 0);
  let lean = 0;
  for (const nest of nests) {
    one.copy(foot).sub(middleOf(nest)).setY(0);
    const off = Math.max(Math.abs(one.x), Math.abs(one.z)) - 0.5, near = 1 - (Math.max(0, off) / REACH) ** 2;
    if (near <= 0) continue;
    lean = Math.max(lean, off <= 0 ? FLAT : BESIDE * near);
    away.addScaledVector(one.normalize(), near);
  }
  if (!lean) return matrix;
  if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
  turned.makeRotationAxis(axis.set(away.z, 0, -away.x).normalize(), lean).setPosition(foot);
  return matrix.premultiply(moved.makeTranslation(-foot.x, -foot.y, -foot.z)).premultiply(turned);
}
