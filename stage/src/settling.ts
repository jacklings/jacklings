// Everything comes to rest: blocks that nothing holds fall, items and bodies fall to what is
// under them, liquids flow, what lacks what it needs then goes, and what falls out of the world is lost.

import { ITEM, SIDES, placeKey } from '@jacklings/record';
import { floating, lacks, rest, restingPlace, clings } from './holding.ts';
import { falls, type Place } from './sdk.ts';
import type { Piece, World } from './world.ts';

const LOST = 'The ground under you is gone. You fall out of the world.';

function held(world: World): Set<string> {
  const { grid } = world, held = new Set<string>(), spreading: Place[] = [];
  const stands = (at: Place) => grid.solid(at) && !falls(grid.thingAt(at)!);
  const hold = (x: number, y: number, z: number) => {
    held.add(placeKey([x, y, z]));
    spreading.push([x, y, z]);
  };
  for (const [[x, y, z], block] of grid.all()) {
    if (!falls(block.def)) continue;
    if (floating(world, [x, y, z], block.def) || world.bodyAt([x, y, z - 1]) || stands([x, y, z - 1]) || clings(world, [x, y, z], block.def).some(stands))
      hold(x, y, z);
  }
  while (spreading.length) {
    const [x, y, z] = spreading.pop()!;
    const sticky = grid.thingAt([x, y, z])!.sticky;
    const reached: Place[] = [[x, y, z + 1]];
    for (const [dx, dy] of Object.values(SIDES)) {
      const beside = grid.thingAt([x + dx, y + dy, z]);
      if (beside !== undefined && (sticky || beside.sticky)) reached.push([x + dx, y + dy, z]);
    }
    for (const [rx, ry, rz] of reached) {
      const thing = grid.thingAt([rx, ry, rz]);
      if (thing !== undefined && falls(thing) && !held.has(placeKey([rx, ry, rz]))) hold(rx, ry, rz);
    }
  }
  return held;
}

function fall(world: World): boolean {
  const { grid } = world;
  for (let round = 0; round < 10_000; round++) {
    const kept = held(world);
    let lowest: Piece | null = null;
    for (const [[x, y, z], block] of grid.all()) {
      if (!falls(block.def) || kept.has(placeKey([x, y, z]))) continue;
      if (!lowest || z < lowest.at[2]) lowest = block;
    }
    if (!lowest) return round > 0;
    const [x, y, z] = lowest.at;
    const came = world.drop(lowest, [x, y, z - 1]);
    if (came) world.falls(lowest, came);
  }
  return true;
}

function flow(world: World): boolean {
  const { grid } = world;
  let flowed = false;
  const free = (at: Place) => grid.at(at) === undefined && !world.bodyAt(at);
  for (const spreading = grid.liquidPlaces(); spreading.length;) {
    const at = spreading.pop()!, [x, y, z] = at, block = grid.get(at);
    if (!block?.def.liquid) continue;
    const below: Place = [x, y, z - 1];
    if (free(below)) {
      if (world.drop(block, below)) spreading.push(block.at);
      flowed = true;
      continue;
    }
    for (const [dx, dy] of Object.values(SIDES)) {
      const beside: Place = [x + dx, y + dy, z];
      if (!free(beside) || !rest(world, beside)) continue;
      world.place(block.kind, beside);
      spreading.push(beside);
      flowed = true;
    }
  }
  return flowed;
}

/** What lies where it lacks something it needs. */
function wither(world: World): boolean {
  const lying = [...[...world.grid.all()].map(([, block]) => block), ...world.growths.values(), ...[...world.loose].filter(piece => piece.what === ITEM && piece.at)];
  const withers = lying.filter(piece => lacks(world, piece.at, piece));
  for (const piece of withers) world.remove(piece);
  return withers.length > 0;
}

export function settle(world: World): void {
  for (let round = 0, moved = true; moved && round < 100; round++) {
    moved = fall(world);
    for (const lies of [...world.loose].filter(piece => piece.what === ITEM && piece.at)) {
      const came = restingPlace(world, lies.at);
      if (came && came[2] === lies.at[2]) continue;
      moved = true;
      if (came) world.fell(lies, came);
      else world.remove(lies);
    }
    for (const body of world.bodies()) {
      const came = rest(world, body.at, body);
      if (came && came[2] === body.at[2]) continue;
      moved = true;
      if (came) world.move(body, came);
      else world.die(body, 'lost', LOST);
    }
    moved = flow(world) || moved;
    moved = wither(world) || moved;
  }
}
