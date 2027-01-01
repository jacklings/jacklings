// The blocks of a stage, by place: which block fills which place, and what follows from that alone:
// what is solid, open, or out of the world. An index of the world; what happened to a block is in the record.

import { cellKey, placeKey, placeOf, SIDES } from '@jacklings/record';
import { falls, type Cell, type Thing, type Place } from './sdk.ts';

/** What the grid holds: any block thing. */
export interface Filling { kind: string; def: Thing }

/** Where a liquid flows to from where it is. */
const FLOWS: readonly Place[] = [[0, 0, -1], ...Object.values(SIDES).map(([dx, dy]): Place => [dx, dy, 0])];

/** Whether a cell so far off is in a round of this radius. */
export const inDisc = (dx: number, dy: number, radius: number): boolean => dx * dx + dy * dy <= radius * radius + radius;

export class Grid<Block extends Filling = Filling> {
  private readonly blocks = new Map<string, Block>();
  private readonly columns = new Map<string, Map<number, Block>>();
  /** The liquids beside or above a place without a block. */
  private readonly spilling = new Map<string, Place>();
  private readonly falling = new Map<string, Place>();
  /** Where a block came or went since whoever reads them took them away. */
  readonly changes: Place[] = [];

  get(at: Place): Block | undefined {
    return this.blocks.get(placeKey(at));
  }

  at(at: Place): string | undefined {
    return this.get(at)?.kind;
  }

  thingAt(at: Place): Thing | undefined {
    return this.get(at)?.def;
  }

  all(): Iterable<[place: Place, block: Block]> {
    const places = this.blocks;
    return (function* () {
      for (const [key, block] of [...places]) yield [placeOf(key), block] as [Place, Block];
    })();
  }

  set(at: Place, block: Block): void {
    const [x, y, z] = at, key = placeKey([x, y, z]);
    this.blocks.set(key, block);
    this.changes.push([x, y, z]);
    let column = this.columns.get(cellKey([x, y]));
    if (!column) this.columns.set(cellKey([x, y]), column = new Map());
    column.set(z, block);
    if (falls(block.def)) this.falling.set(key, at);
    else this.falling.delete(key);
    this.spills(at);
  }

  remove([x, y, z]: Place): Block | undefined {
    const key = placeKey([x, y, z]), block = this.blocks.get(key);
    if (!block) return undefined;
    this.blocks.delete(key);
    this.changes.push([x, y, z]);
    this.falling.delete(key);
    const column = this.columns.get(cellKey([x, y]))!;
    column.delete(z);
    if (!column.size) this.columns.delete(cellKey([x, y]));
    this.spills([x, y, z]);
    return block;
  }

  /** A block came or went: what it is, and what may flow there, spills now or no more. */
  private spills([x, y, z]: Place): void {
    for (const [dx, dy, dz] of [[0, 0, 0], ...FLOWS] as const) {
      const from: Place = [x - dx, y - dy, z - dz], key = placeKey(from);
      if (this.blocks.get(key)?.def.liquid && FLOWS.some(([fx, fy, fz]) => !this.blocks.has(placeKey([from[0] + fx, from[1] + fy, from[2] + fz])))) this.spilling.set(key, from);
      else this.spilling.delete(key);
    }
  }

  column(cell: Cell): [number, string][] {
    return [...(this.columns.get(cellKey(cell)) ?? [])].sort((a, b) => a[0] - b[0]).map(([z, block]) => [z, block.kind]);
  }

  height(cell: Cell): number {
    const column = this.columns.get(cellKey(cell));
    return column ? Math.max(...column.keys()) + 1 : 0;
  }

  top(cell: Cell): string | undefined {
    const column = this.columns.get(cellKey(cell));
    return column?.get(Math.max(...column.keys()))?.kind;
  }

  liquidAt(at: Place): boolean {
    return !!this.thingAt(at)?.liquid;
  }

  /** Where the liquids are that have a place without a block to flow to. */
  spillingPlaces(): Place[] {
    return [...this.spilling.values()];
  }

  /** Where the blocks are that fall once nothing holds them. */
  fallingPlaces(): Place[] {
    return [...this.falling.values()];
  }

  solid(at: Place): boolean {
    const thing = this.thingAt(at);
    return thing !== undefined && !thing.liquid;
  }

  open(at: Place): boolean {
    return !this.solid(at);
  }

  clear(x: number, y: number, from: number, to: number): boolean {
    for (let z = from; z <= to; z++) if (!this.open([x, y, z])) return false;
    return true;
  }

  /** Out of the world: no block at it or under it. */
  beyond([x, y, z]: Place): boolean {
    const column = this.columns.get(cellKey([x, y]));
    return !column || Math.min(...column.keys()) > z;
  }

  under([x, y, z]: Place): string | undefined {
    return this.solid([x, y, z - 1]) ? this.at([x, y, z - 1]) : undefined;
  }
}
