// The record as the world writes it: each piece as the record last said it, what changed of it in a
// moment, written as one line, and the scenery of the start, before any line is.

import type { Scenery, Written } from '@jacklings/host';
import { BLOCK, HOST, hasBody, hasKinds, isMind, sectioned, type Id, type Now, type Position, type Ref, type ThingState } from '@jacklings/record';
import type { Facts, Route } from './sdk.ts';
import type { Piece, World } from './world.ts';

interface Pending { facts: Facts; path: Position[]; over?: number; enters?: true }

const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

export class Writer {
  private readonly pending = new Map<Piece, Pending>();
  private readonly counted: Record<string, number> = {};
  /** Until the scene starts, nothing is written: what there is then is the start line's. */
  starting = true;

  private readonly world: World;

  constructor(world: World) {
    this.world = world;
  }

  newId(what: string): string {
    return `${what[0]}${this.counted[what] = (this.counted[what] ?? 0) + 1}`;
  }

  /** As the record knows it now. */
  refOf(piece: Piece): Ref {
    if (piece.what !== BLOCK) return { what: piece.what, id: piece.id };
    const { id, at } = piece.recorded as { id?: Id; at?: Position };
    return id !== undefined ? { what: BLOCK, id } : { what: BLOCK, at: at! };
  }

  /** All but its facts. */
  private structureOf(piece: Piece): Record<string, unknown> {
    const body = hasBody(piece) && piece.what !== HOST;
    const state: Record<string, unknown> = {
      ...hasKinds(piece.what) && { kind: piece.kind },
      at: piece.at ? [...piece.at] : undefined,
      heldBy: piece.holder?.id,
      turn: piece.turned,
      tilt: piece.tilt || undefined,
      ...body && { status: piece.status, why: piece.why },
    };
    if (isMind(piece.what)) Object.assign(state, { name: piece.name, names: this.world.names.shown(piece) });
    if (piece.what === BLOCK && !piece.at) state.id = piece.id;
    return state;
  }

  private stateOf(piece: Piece): ThingState {
    const state = Object.fromEntries(Object.entries(this.structureOf(piece)).filter(([, value]) => value !== undefined));
    return { what: piece.what, ...piece.what !== BLOCK && { id: piece.id }, ...this.world.recorded(piece.facts) as Facts, ...state } as ThingState;
  }

  send(line: Written): number | undefined {
    return this.starting ? undefined : this.world.host.write(line);
  }

  write(line: Written): number | undefined {
    this.flush();
    return this.send(line);
  }

  pendingOf(piece: Piece): Pending {
    let found = this.pending.get(piece);
    if (!found) this.pending.set(piece, found = { facts: {}, path: [] });
    return found;
  }

  /** It is different now: written with all else it becomes in this moment. */
  touch(piece: Piece, route?: Route): void {
    const pending = this.pendingOf(piece);
    if (route?.path) pending.path.push(...route.path);
    else if (piece.at) pending.path.push([...piece.at] as Position);
    if (route?.over !== undefined) pending.over = (pending.over ?? 0) + route.over;
  }

  /** What changed so far is written: of each piece what differs from what the record says of it. */
  flush(): Map<Piece, number | undefined> {
    const written = new Map<Piece, number | undefined>();
    // Live: what a line written here makes the host ask of the stage may flush too.
    for (const [piece, { facts, path, over, enters }] of this.pending) {
      this.pending.delete(piece);
      if (!piece.entered || piece.gone) continue;
      if (enters) {
        piece.recorded = this.stateOf(piece);
        written.set(piece, this.send({ type: 'enter', thing: this.stateOf(piece) }));
        continue;
      }
      const state = this.stateOf(piece), now: Record<string, unknown> = {};
      for (const name of new Set([...Object.keys(state), ...Object.keys(piece.recorded)]))
        if (name !== 'id' && !same(state[name], piece.recorded[name])) now[name] = state[name] ?? null;
      if (piece.what === BLOCK && state.id !== undefined && piece.recorded.id === undefined) now.id = state.id;
      Object.assign(now, this.world.recorded(facts));
      if (!Object.keys(now).length) continue;
      const step = path.length === 1 && same(path[0], now.at), moved = Array.isArray(now.at) && path.length && !step;
      const ref = this.refOf(piece);
      piece.recorded = state;
      written.set(piece, this.send({ type: 'change', thing: ref, now: now as Now, ...moved && { path }, ...moved && over !== undefined && { over } }));
    }
    return written;
  }

  /** It comes onto the stage: written with all it becomes in this moment, facts its `appears` sets too. */
  entering(piece: Piece): void {
    if (this.starting) return;
    piece.entered = true;
    this.pendingOf(piece).enters = true;
  }

  /** The record has it already, as it is. */
  stands(piece: Piece): void {
    piece.entered = true;
    piece.recorded = this.stateOf(piece);
  }

  /** It is no more: what it became in this moment is written first, then that it is gone. */
  exit(piece: Piece): void {
    if (piece.gone) return;
    this.flush();
    this.world.stops(piece);
    this.world.names.forget(piece);
    if (piece.entered) this.send({ type: 'exit', thing: this.refOf(piece) });
  }

  /** What there is before anything happens. From then on, lines are written. */
  scenery(): Scenery {
    this.flush();
    const blocks: ThingState[] = [], things: ThingState[] = [], growths = [...this.world.growths.all()].map(([, piece]) => piece);
    for (const [, piece] of this.world.grid.all()) blocks.push(this.stateOf(piece));
    for (const piece of [this.world.stagePiece, ...this.world.loose, ...growths]) if (piece !== this.world.stagePiece || Object.keys(piece.facts).length) things.push(this.stateOf(piece));
    for (const piece of [...[...this.world.grid.all()].map(([, piece]) => piece), ...this.world.loose, ...growths, this.world.stagePiece]) {
      piece.entered = true;
      piece.recorded = this.stateOf(piece);
    }
    this.starting = false;
    return { blocks: sectioned(blocks), things };
  }

  /** To the record the same piece as another, which is gone: what was to be written of it is of this one. */
  pass(was: Piece, piece: Piece): Pending {
    const pending = this.pending.get(was) ?? { facts: {}, path: [] };
    this.pending.delete(was);
    this.pending.set(piece, pending);
    return pending;
  }
}
