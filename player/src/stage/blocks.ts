// The blocks of a stage and what grows on them, drawn as they stand, each turned and leaning as the record says. All boxes
// of one size of one look are one mesh, however many there are of it; only what moves by itself,
// or shows a part by its joints, is a thing of its own.

import * as THREE from 'three';
import type { Looks, Shape, Part, Triple } from '@jacklings/looks';
import type { Position } from '@jacklings/record';
import { holdsOn, type KindAt, type Standing } from '../staged.ts';
import { Ghosts } from './ghost.ts';
import { movingJoints } from './motions.ts';
import { PRESSED, part as parted } from './parting.ts';
import { geometry, painted, roundedBox, tint } from './paint.ts';
import { Rig, shapeOf } from './rig.ts';
import { COLOURS, SEA, SIXTEENTH, middleOf, orient, spot } from './space.ts';

export const BLOCK_SCALE = 0.94;
const ABOVE_GROUND = 0.5, GROUND_REACH = 3, FULL = 16, NO_COLOUR = '#888';

const column = (x: number, y: number) => (x + 4096) * 8192 + y + 4096;

/** Plain: a cube of its colour, no shape and no water. */
export const isPlain = (block: Pick<Standing, 'worn' | 'look'>): boolean => !block.worn.shape && !block.look.surface;

/** Whether a shape fills its block to the top, as the soil of a field does: then it is ground, whatever grows on it. */
const fills = ({ parts }: Shape): boolean => parts.some(({ size: [wide, high, deep], at: [x, y, z], joint, when }) => !joint && !when && wide >= FULL && deep >= FULL && !x && !z && y + high / 2 === FULL / 2);

export const blockMaterial = (block: Pick<Standing, 'worn'>, colour: THREE.ColorRepresentation = block.worn.colour ?? NO_COLOUR) =>
  new THREE.MeshLambertMaterial({ color: colour, ...(block.worn.opacity ?? 1) < 1 && { transparent: true, opacity: block.worn.opacity, depthWrite: false } });

/** Where a part rests in its shape, from the joints it hangs on. */
export function restOf(shape: Shape, part: Part): Triple {
  const at: Triple = [...part.at];
  for (let joint = part.joint; joint !== undefined; joint = shape.joints?.[joint]?.on) {
    const from = shape.joints?.[joint]?.at ?? [0, 0, 0];
    at[0] += from[0]; at[1] += from[1]; at[2] += from[2];
  }
  return at;
}

export class Blocks {
  readonly object = new THREE.Group();
  readonly lively = new THREE.Group();
  readonly ghosts = new Ghosts();
  readonly cube = new THREE.BoxGeometry(1, 1, 1);
  private rigs: Rig[] = [];
  private kinds = new Map<string, string>();
  private standing = new Map<string, Standing>();
  private tops = new Map<number, number>();
  private ground = new Map<number, number>();
  private lowest = 0;
  private shapes: Looks['shapes'] = {};
  private readonly placed = new THREE.Object3D();
  private readonly offset = new THREE.Matrix4();

  readonly kindAt: KindAt = (at, what) => this.kinds.get(`${what} ${at}`);

  topAt(x: number, y: number): number {
    return this.tops.get(column(x, y)) ?? -1;
  }

  /** The block at a cell. */
  at(at: Position): Standing | undefined {
    return this.standing.get(String(at));
  }

  private isGround(block: Standing): boolean {
    const shape = shapeOf(this.shapes, block.worn.shape);
    return isPlain(block) || (!block.look.surface && !!shape && fills(shape));
  }

  draw(blocks: readonly Standing[], growths: readonly Standing[], shapes: Looks['shapes']): void {
    this.clear();
    this.shapes = shapes;
    const alike = new Map<string, Standing[]>();
    for (const block of blocks) {
      const [x, y, z] = block.at, at = column(x, y);
      this.standing.set(String(block.at), block);
      if (z > this.topAt(x, y)) this.tops.set(at, z);
      this.lowest = Math.min(this.lowest, z);
      if (this.isGround(block) && z + 1 > (this.ground.get(at) ?? -Infinity)) this.ground.set(at, z + 1);
    }
    for (const one of [...blocks, ...growths]) {
      if (one.thing.kind !== undefined) this.kinds.set(`${one.thing.what} ${one.at}`, one.thing.kind);
      (alike.get(one.wears) ?? alike.set(one.wears, []).get(one.wears)!).push(one);
    }
    this.drawDry(blocks);
    for (const list of alike.values()) {
      const first = list[0]!, shape = shapeOf(shapes, first.worn.shape);
      if (first.look.surface === 'water') this.drawWater(list);
      else if (shape) this.drawShaped(shape, list);
      else this.drawPlain(list);
    }
    for (const mesh of this.object.children as THREE.Mesh[]) {
      const material = mesh.material as THREE.Material;
      if (!material.colorWrite) continue;
      mesh.material = this.ghosts.of(material);
      mesh.userData.ghost = true;
    }
  }

  live(seconds: number): boolean {
    let moving = false;
    for (const rig of this.rigs) moving = rig.live(seconds) || moving;
    return moving;
  }

  groundFloor(at: THREE.Vector3): number {
    const x = at.x, y = -at.z;
    let floor = -Infinity;
    for (let cx = Math.floor(x - GROUND_REACH); cx <= Math.floor(x + GROUND_REACH); cx++) {
      for (let cy = Math.floor(y - GROUND_REACH); cy <= Math.floor(y + GROUND_REACH); cy++) {
        const top = this.ground.get(column(cx, cy));
        if (top === undefined) continue;
        const off = Math.hypot(Math.max(cx - x, 0, x - cx - 1), Math.max(cy - y, 0, y - cy - 1));
        if (off <= GROUND_REACH) floor = Math.max(floor, top + ABOVE_GROUND - off);
      }
    }
    return floor;
  }

  /** How high the ground of a column is for one who stands at the height `z`: up on what is in the way there, else down to what is below, water too; the sea where nothing is. */
  groundAt(x: number, y: number, z: number): number {
    const grounds = (at: number): Standing | undefined => {
      const block = this.at([x, y, at]);
      return block && (this.isGround(block) || block.look.surface === 'water') ? block : undefined;
    };
    let on = Math.floor(z);
    if (grounds(on)) while (grounds(on + 1)) on++;
    else while (on >= this.lowest && !grounds(on)) on--;
    const block = grounds(on);
    return !block ? SEA : block.look.surface === 'water' ? on + 1 + SEA : on + 1;
  }

  private clear(): void {
    for (const mesh of this.object.children as THREE.InstancedMesh[]) {
      mesh.dispose();
      if (mesh.userData.ghost) (mesh.material as THREE.Material).dispose();
    }
    this.object.clear();
    this.lively.clear();
    this.rigs = [];
    this.kinds = new Map();
    this.standing = new Map();
    this.tops = new Map();
    this.ground = new Map();
    this.lowest = 0;
  }

  private instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    this.object.add(mesh);
    return mesh;
  }

  /** In its cell, turned and leaning, and as large as `scale`. */
  private place(block: Standing, scale: number): THREE.Object3D {
    const { placed } = this;
    placed.position.copy(middleOf(block.at));
    orient(placed, block.turn, block.tilt);
    placed.scale.setScalar(scale);
    placed.updateMatrix();
    return placed;
  }

  /** Blocks are a little lighter and darker by turns, so that each can be told apart. */
  private drawPlain(list: Standing[]): void {
    const first = list[0]!, colour = new THREE.Color(first.worn.colour ?? NO_COLOUR), shade = new THREE.Color();
    const mesh = this.instanced(this.cube, blockMaterial(first, '#fff'), list.length);
    list.forEach((block, i) => {
      const [x, y, z] = block.at;
      mesh.setColorAt(i, shade.copy(colour).multiplyScalar((x + y + z) % 2 ? 1 : 0.9));
      const { matrix } = this.place(block, 1);
      if (block.nests?.some(nest => String(nest) === String(block.at))) matrix.premultiply(this.offset.makeScale(1, PRESSED, 1).setPosition(0, z * (1 - PRESSED), 0));
      mesh.setMatrixAt(i, matrix);
    });
  }

  /** Water is one surface with the sea: where it stands above the sea, its top is as high. */
  private drawWater(list: Standing[]): void {
    const own = list.filter(({ at: [, , z] }) => z !== -1), { placed } = this;
    if (!own.length) return;
    const mesh = this.instanced(this.cube, new THREE.MeshLambertMaterial({ color: COLOURS.water }), own.length);
    own.forEach(({ at: [x, y, z] }, i) => {
      placed.position.copy(spot(x + 0.5, y + 0.5, z + (1 + SEA) / 2));
      placed.rotation.set(0, 0, 0);
      placed.scale.set(1, 1 + SEA, 1);
      placed.updateMatrix();
      mesh.setMatrixAt(i, placed.matrix);
    });
  }

  /** Where the land is below the sea and no water stands over it, the sea is not drawn. */
  private drawDry(blocks: readonly Standing[]): void {
    const filled = new Set(blocks.filter(({ at: [, , z] }) => z === -1).map(({ at: [x, y] }) => `${x},${y}`)), { placed } = this;
    const dry = [...new Map(blocks.filter(({ at: [x, y, z] }) => z < -1 && !filled.has(`${x},${y}`)).map(({ at: [x, y] }): [string, [number, number]] => [`${x},${y}`, [x, y]])).values()];
    if (!dry.length) return;
    const mesh = this.instanced(geometry('dry', () => new THREE.PlaneGeometry(1, 1)), new THREE.MeshBasicMaterial({ colorWrite: false }), dry.length);
    mesh.renderOrder = 1;
    mesh.raycast = () => {};
    dry.forEach(([x, y], i) => {
      placed.position.copy(spot(x + 0.5, y + 0.5, SEA + 0.01));
      placed.rotation.set(0, 0, 0);
      placed.scale.setScalar(1);
      placed.updateMatrix();
      mesh.setMatrixAt(i, placed.matrix);
    });
  }

  /** What stands still is drawn at once, as is growth that gives way; a part on a moving joint, or shown by its joints, with the block's rig. */
  private drawShaped(shape: Shape, list: Standing[]): void {
    const first = list[0]!, base = first.worn.colour ?? shape.colour ?? NO_COLOUR, opacity = first.worn.opacity ?? 1, tinted = new THREE.Color();
    const moving = movingJoints(shape), rigged = (part: Part) => (part.joint !== undefined && moving.has(part.joint)) || (!!part.when && 'away' in part.when);
    const shows = (part: Part, block: Standing) => !part.when || holdsOn(part.when, block.thing, this.kindAt);
    shape.parts.forEach(part => {
      const there = list.filter(block => (block.nests || !rigged(part)) && shows(part, block));
      if (!there.length) return;
      const mesh = this.instanced(roundedBox(part.size, part.round), painted(tint(part, base, tinted), !!part.glows, opacity), there.length);
      this.offset.makeTranslation(...restOf(shape, part).map(far => far * SIXTEENTH) as Triple);
      there.forEach((block, i) => {
        const { matrix } = this.place(block, 1);
        matrix.multiply(this.offset);
        mesh.setMatrixAt(i, block.nests ? parted(matrix, block.at[2], block.nests) : matrix);
      });
    });
    if (!shape.parts.some(rigged) && !shape.motions?.length && !shape.gives?.length) return;
    for (const block of list) {
      const rig = new Rig(shape, { colour: base, opacity, seed: block.at[0] * 31 + block.at[1] * 7 + block.at[2],
                                  has: part => rigged(part) && !block.nests, holds: when => holdsOn(when, block.thing, this.kindAt) });
      rig.object.position.copy(middleOf(block.at));
      orient(rig.object, block.turn, block.tilt);
      this.lively.add(rig.object);
      this.rigs.push(rig);
    }
  }
}
