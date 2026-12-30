// The names jacklings give to things, each its own: to somebody, an item, a block, a place or
// itself. And the names of the others each was told, where they have names. A name is kept with the
// thing it is of, so it goes where the thing goes; the record keys it by the thing as it knows it.

import { JACKLING, cellKey, cellOf, isMind, keyOf, placeKey } from '@jacklings/record';
import type { Cell } from './sdk.ts';
import type { Piece, World } from './world.ts';

/** A piece, or a place by its cell. */
export type Nameable = Piece | Cell;

export type Named = { piece: Piece } | { place: Cell };

const STRANGERS = ['Someone', 'Someone else', 'A third one', 'A fourth one', 'A fifth one', 'A sixth one', 'A seventh one', 'An eighth one'];

const isCell = (thing: Nameable): thing is Cell => Array.isArray(thing);

export class Names {
  private readonly world: World;
  private readonly given = new Map<Piece, Map<Piece | string, string>>();
  private readonly told = new Map<Piece, Map<Piece, string>>();
  private readonly met = new Map<Piece, Piece[]>();

  constructor(world: World) {
    this.world = world;
  }

  private keyOf(thing: Nameable): Piece | string {
    return isCell(thing) ? cellKey(thing) : thing;
  }

  give(namer: Piece, thing: Nameable, name: string): void {
    if (!isMind(namer.what)) return;
    if (!this.given.has(namer)) this.given.set(namer, new Map());
    this.given.get(namer)!.set(this.keyOf(thing), name);
    this.world.touch(namer);
  }

  /** It knows the name the other gave itself. */
  know(namer: Piece, other: Piece): void {
    const name = this.ownName(other);
    if (namer.what !== JACKLING || name === undefined) return;
    if (!this.told.has(namer)) this.told.set(namer, new Map());
    this.told.get(namer)!.set(other, name);
  }

  of(namer: Piece, thing: Nameable): string | undefined {
    if (namer.what !== JACKLING) return undefined;
    const key = this.keyOf(thing);
    return this.given.get(namer)?.get(key) ?? (typeof key === 'string' ? undefined : this.told.get(namer)?.get(key));
  }

  ownName(body: Piece): string | undefined {
    return this.given.get(body)?.get(body);
  }

  stranger(me: Piece, other: Piece): string {
    const met = this.met.get(me) ?? [];
    if (!met.includes(other)) this.met.set(me, [...met, other]);
    const nth = this.met.get(me)!.indexOf(other);
    return STRANGERS[nth] ?? `Stranger ${nth + 1}`;
  }

  meant(namer: Piece, name: string): Named | undefined {
    const wanted = name.trim().toLowerCase();
    for (const [key, given] of [...this.given.get(namer) ?? [], ...this.told.get(namer) ?? []]) {
      if (given.toLowerCase() !== wanted) continue;
      if (typeof key === 'string') return { place: cellOf(key) };
      if (!key.gone && !(key.status === 'dead')) return { piece: key };
    }
    return undefined;
  }

  /** A block that became another thing keeps the names it had. */
  pass(from: Piece, to: Piece): void {
    for (const mine of this.given.values()) {
      const name = mine.get(from);
      if (name === undefined) continue;
      mine.delete(from);
      mine.set(to, name);
    }
  }

  forget(piece: Piece): void {
    for (const [namer, mine] of this.given) if (mine.delete(piece)) this.world.touch(namer);
  }

  /** What it calls others, as the record keys them. */
  shown(namer: Piece): Record<string, string> | undefined {
    const names = [...this.given.get(namer) ?? []].filter(([key]) => key !== namer).map(([key, name]) => {
      const at = typeof key === 'string' ? cellOf(key) : undefined;
      return [at ? placeKey([...at, 0]) : keyOf(this.world.refOf(key as Piece)), name];
    });
    return names.length ? Object.fromEntries(names) : undefined;
  }
}
