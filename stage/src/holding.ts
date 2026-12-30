// What holds a thing up, and where it comes to rest when nothing does: what is under it, a solid block
// or somebody; a block also a neighbour it hangs on, and the liquid it floats in. Held, it stays if it lacks
// nothing else it needs (needs.ts). Under the lowest block of a cell the world ends: what falls there is lost.

import { BLOCK, GROWTH, SIDES } from '@jacklings/record';
import { barred, type Placeable } from './needs.ts';
import { type Body, type Cell, type Thing, type Place, type Step } from './sdk.ts';
import type { World } from './world.ts';

export function supported(world: World, [x, y, z]: Place, self?: Body): boolean {
  return world.grid.solid([x, y, z - 1]) || !!world.bodyAt([x, y, z - 1], { but: self });
}

export function clings(world: World, [x, y, z]: Place, thing: Thing): Place[] {
  const { grid } = world;
  return Object.values(SIDES).map(([dx, dy]): Place => [x + dx, y + dy, z])
    .filter(beside => grid.solid(beside) && (thing.sticky || grid.thingAt(beside)!.sticky));
}

export function floating(world: World, [x, y, z]: Place, thing: Thing): boolean {
  const { grid } = world;
  return !!thing.floats && [[0, 0] as const, ...Object.values(SIDES)].some(([dx, dy]) => grid.liquidAt([x + dx, y + dy, z]));
}

export function isHeld(world: World, at: Place, thing: Thing): boolean {
  return supported(world, at) || clings(world, at, thing).length > 0 || floating(world, at, thing);
}

export function stays(world: World, at: Place, thing: Placeable): boolean {
  const held = thing.what === BLOCK ? isHeld(world, at, thing.def) : thing.what === GROWTH || supported(world, at);
  return held && !barred(world, at, thing);
}

/** Where a block let go at a free place comes to rest; null: out of the world. */
export function comesToRest(world: World, [x, y, from]: Place, thing: Thing): Place | null {
  for (let z = from; !world.grid.beyond([x, y, z]); z--) if (isHeld(world, [x, y, z], thing)) return [x, y, z];
  return null;
}

/** Where what falls from here stands; null: it falls out of the world. */
export function rest(world: World, [x, y, z]: Place, self?: Body): Place | null {
  for (; !world.grid.beyond([x, y, z]); z--) if (supported(world, [x, y, z], self)) return [x, y, z];
  return null;
}

export function restingPlace(world: World, [x, y, z]: Place): Place | null {
  while (!world.grid.open([x, y, z])) z++;
  return rest(world, [x, y, z]);
}

export function wayTo(world: World, body: Body, [x, y]: Cell, up: number): Step {
  const { grid } = world, [mx, my, mz] = body.at, head = body.tall - 1;
  const stands = (z: number): Step => {
    const under = world.block([x, y, z - 1]);
    return under && grid.solid([x, y, z - 1]) && under.def.soft ? { wall: under } : { to: [x, y, z] };
  };
  if (grid.clear(x, y, mz, mz + head)) {
    const to = rest(world, [x, y, mz], body);
    return to ? stands(to[2]) : { edge: true };
  }
  for (let z = mz + 1; z <= mz + up; z++)
    if (grid.under([x, y, z]) !== undefined && grid.clear(x, y, z, z + head) && grid.clear(mx, my, mz + head + 1, z + head)) return stands(z);
  let wall = mz;
  while (grid.open([x, y, wall])) wall++;
  return { wall: world.block([x, y, wall])! };
}
