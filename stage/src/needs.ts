// What a thing needs around it to be where it is: what its `needs` say, and of a growth a block it stands on.
// Asked again only of a thing that moved or changed, and of those with a place in view where a block or a
// growth came or went. Without what it cannot be without, it goes; of any other need, the need says what comes of it.

import { GROWTH } from '@jacklings/record';
import { inDisc } from './grid.ts';
import { ABOVE, BELOW, BESIDE, type Cell, type Need, type Place, type Spot, type Thing } from './sdk.ts';
import type { Piece, World } from './world.ts';

/** A thing as it would be somewhere. */
export interface Placeable { what: string; def: Thing }

const OWN_CELL: readonly Spot[] = [[0, 0]];
const WORDS: readonly [at: readonly Spot[], said: string][] = [[BELOW, 'below'], [ABOVE, 'above'], [BESIDE, 'beside it']];

const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((n, axis) => n === b[axis]);
const alike = (steps: readonly Spot[], at: readonly Spot[]): boolean => steps.length === at.length && steps.every((step, i) => same(step, at[i]!));
const cellFrom = ([x, y]: Place, [dx, dy]: Spot): Cell => [x + dx, y + dy];

function met(world: World, from: Place, { is, at = OWN_CELL, within = 0 }: Need): boolean {
  const has = (there: Place) => !!(world.grid.thingAt(there)?.[is] || world.growths.thingAt(there)?.[is]);
  return at.some(step => world.disc(within, cellFrom(from, step)).some(cell => (step.length === 3 ? has([...cell, from[2] + step[2]])
    : [...world.grid.column(cell), ...world.growths.column(cell)].some(([z]) => has([...cell, z])))));
}

/** Whether what is at a place may be what a thing needs. */
const looksAt = (from: Place, there: Place, { at = OWN_CELL, within = 0 }: Pick<Need, 'at' | 'within'>): boolean => at.some(step => {
  const [x, y] = cellFrom(from, step);
  return inDisc(there[0] - x, there[1] - y, within) && (step.length === 2 || there[2] === from[2] + step[2]);
});

function said({ is, at, within }: Need): string {
  const where = at && (WORDS.find(([steps]) => alike(steps, at))?.[1] ?? `at ${at.map(step => `(${step.join(', ')})`).join(' or ')} from it`);
  const range = within && `within ${within} step${within === 1 ? '' : 's'}`;
  return `something ${is} ${where && range ? `${where}, or ${range} of there` : where ?? range ?? 'in its cell'}`;
}

const UNDER = 'the ground under it';
/** What a thing has lost that goes for this need. */
const lostOf = ({ is, at, within }: Need): string => (is === 'fertile' && at && alike(BELOW, at) && !within ? UNDER : 'what it needs');

const ROOTS = { at: BELOW };
const rootless = (world: World, at: Place, what: string): boolean => what === GROWTH && !world.grid.get([at[0], at[1], at[2] - 1]);

/** What a thing cannot be without and lacks at a place: as what it needs there, and as what it lost if it was there. */
function lacks(world: World, at: Place, { what, def }: Placeable): { needs: string; lost: string } | undefined {
  if (rootless(world, at, what)) return { needs: 'a block below', lost: UNDER };
  const need = def.needs?.find(need => !need.without && !met(world, at, need));
  return need && { needs: said(need), lost: lostOf(need) };
}

/** Why a thing cannot be at a place, for what it lacks there. */
export const barred = (world: World, at: Place, thing: Placeable): string | undefined => lacks(world, at, thing)?.needs;

/** How a thing is without one of its needs, or was. `worn`: how many steps worse it is for it. */
interface Going { lacking?: boolean; worn: number; stop?: () => void }

export class Needing {
  private readonly world: World;
  /** Every thing that needs something: where it was when last asked, and how each need it can be without goes. */
  private readonly things = new Map<Piece, { at?: Place; goes: Map<Need, Going> }>();

  constructor(world: World) {
    this.world = world;
  }

  add(piece: Piece): void {
    if (piece.what === GROWTH || piece.def.needs) this.things.set(piece, { goes: new Map(piece.def.needs?.filter(need => need.without).map(need => [need, { worn: 0 }])) });
  }

  drop(piece: Piece): void {
    this.things.delete(piece);
  }

  /** A block that became another thing is as worn as it was, for each need they share. */
  pass(was: Piece, piece: Piece): void {
    for (const [need, { worn }] of this.things.get(was)?.goes ?? []) {
      const going = this.things.get(piece)?.goes.get(need);
      if (going) going.worn = worn;
    }
  }

  /** Whether something changed by what things lack, or have again. */
  settle(): boolean {
    const { world } = this, changes = [...world.grid.changes.splice(0), ...world.growths.changes.splice(0)];
    const due = [...this.things].filter(([piece, { at }]) => piece.at && (piece.at !== at || changes.some(there => this.concerns(piece, there))));
    let changed = false;
    for (const [piece, thing] of due) {
      if (piece.gone || !piece.at) continue;
      thing.at = piece.at;
      const lack = lacks(world, piece.at, piece);
      if (lack) {
        world.perish(piece, lack.lost);
        changed = true;
        continue;
      }
      for (const [need, going] of thing.goes) {
        if (piece.gone || !piece.at) break;
        const lacking = !met(world, piece.at, need);
        if (lacking === going.lacking) continue;
        going.lacking = lacking;
        changed = this.goesOn(piece, need, going) || changed;
      }
    }
    return changed;
  }

  private concerns(piece: Piece, there: Place): boolean {
    return (piece.what === GROWTH && looksAt(piece.at, there, ROOTS)) || !!piece.def.needs?.some(need => looksAt(piece.at, there, need));
  }

  /** The next step worse while it lacks what it needs, or back while it has it again: at once, or as its time comes. → whether it was at once. */
  private goesOn(piece: Piece, need: Need, going: Going): boolean {
    const { every, worse, better } = need.without!, { lacking } = going, step = lacking ? worse : better;
    going.stop?.();
    going.stop = undefined;
    if (!step || (lacking ? every === undefined && going.worn : !going.worn)) return false;
    const steps = () => {
      going.worn += lacking ? 1 : -1;
      step(this.world, { thing: piece });
      if (every !== undefined && !piece.gone) this.goesOn(piece, need, going);
    };
    if (every === undefined) steps();
    else going.stop = this.world.timer(piece, every * (0.75 + this.world.random() * 0.5), steps, false);
    return every === undefined;
  }
}
