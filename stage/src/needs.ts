// What a thing needs around it to stay where it is: what its `needs` say, and of a growth a block it stands
// on. Asked again only of a thing that moved or changed, and of those near a place where a block or a growth
// came or went. What lacks something goes, unless its events say what happens then.

import { GROWTH } from '@jacklings/record';
import { inDisc } from './grid.ts';
import { DIRECTIONS, type Cell, type Place, type Property, type Thing, type Where } from './sdk.ts';
import type { Piece, World } from './world.ts';

/** A thing as it would be somewhere. */
export interface Placeable { what: string; def: Thing }

const needsOf = ({ needs = {} }: Thing) => Object.entries(needs) as [Property, Where][];

const same = (a: Place, b: Place): boolean => a.every((n, axis) => n === b[axis]);
const stepped = ([x, y, z]: Place, [dx, dy, dz]: Place): Place => [x + dx, y + dy, z + dz];

function found(world: World, at: Place, property: Property, where: Where): boolean {
  const is = (there: Place) => !!(world.grid.thingAt(there)?.[property] || world.growths.thingAt(there)?.[property]);
  if (typeof where === 'string') return DIRECTIONS[where].some(step => is(stepped(at, step)));
  return world.disc(where.within, [at[0], at[1]]).some(cell => [...world.grid.column(cell), ...world.growths.column(cell)].some(([z]) => is([...cell, z])));
}

/** What of its needs is not met at a place, said. */
function lacks(world: World, at: Place, def: Thing): string | undefined {
  const unmet = needsOf(def).find(([property, where]) => !found(world, at, property, where));
  return unmet && `something ${unmet[0]} ${typeof unmet[1] === 'string' ? unmet[1] : `within ${unmet[1].within} steps`}`;
}

const answers = ({ on }: Thing): boolean => !!on?.lacks;

/** Why a thing cannot be at a place, for what it lacks there. */
export function barred(world: World, at: Place, { what, def }: Placeable): string | undefined {
  if (what === GROWTH && !world.grid.get(stepped(at, DIRECTIONS.below[0]))) return 'a block below';
  return answers(def) ? undefined : lacks(world, at, def);
}

/** Whether what is at one place may be what a thing at another needs. */
function concerns(there: Place, at: Place, { what, def }: Placeable): boolean {
  return (what === GROWTH && same(there, stepped(at, DIRECTIONS.below[0])))
    || needsOf(def).some(([, where]) => (typeof where === 'string' ? DIRECTIONS[where].some(step => same(there, stepped(at, step))) : inDisc(there[0] - at[0], there[1] - at[1], where.within)));
}

export class Needing {
  private readonly world: World;
  /** Every thing that needs something, and where it was when last asked. */
  private readonly asked = new Map<Piece, Place | undefined>();
  private readonly lacking = new Set<Piece>();

  constructor(world: World) {
    this.world = world;
  }

  add(piece: Piece): void {
    if (piece.what === GROWTH || piece.def.needs) this.asked.set(piece, undefined);
  }

  drop(piece: Piece): void {
    this.asked.delete(piece);
    this.lacking.delete(piece);
  }

  /** Whether something went, or was told what it lacks or has again. */
  settle(): boolean {
    const { world } = this, changed = [...world.grid.changes.splice(0), ...world.growths.changes.splice(0)];
    const due = [...this.asked].filter(([piece, at]) => piece.at && (piece.at !== at || changed.some(there => concerns(there, piece.at, piece))));
    let settled = false;
    for (const [piece] of due) {
      if (piece.gone || !piece.at) continue;
      this.asked.set(piece, piece.at);
      if (barred(world, piece.at, piece)) world.remove(piece);
      else {
        const lacking = !!lacks(world, piece.at, piece.def);
        if (lacking === this.lacking.has(piece)) continue;
        this.lacking[lacking ? 'add' : 'delete'](piece);
        world.fire(piece, lacking ? 'lacks' : 'regains');
      }
      settled = true;
    }
    return settled;
  }
}
