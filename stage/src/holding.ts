// What a thing needs to stay where it is. Something that holds it, else it falls: what is under it, a solid
// block or somebody; a block also a neighbour it hangs on, and the liquid it floats in. And what its `needs`
// say, else it goes; a growth always needs a block it stands on. Under the lowest block of a cell the world
// ends: what falls there is lost.

import { BLOCK, GROWTH, SIDES } from '@jacklings/record';
import { DIRECTIONS, type Body, type Cell, type Direction, type Property, type Thing, type Place, type Step } from './sdk.ts';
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

/** What a thing lacks at a place, of what it needs around it, said. */
export function lacks(world: World, [x, y, z]: Place, { what, def }: { what: string; def: Thing }): string | undefined {
  const { grid } = world;
  if (what === GROWTH && !grid.get([x, y, z - 1])) return 'a block below';
  const unmet = (Object.entries(def.needs ?? {}) as [Direction, Property][]).find(([direction, property]) => !DIRECTIONS[direction].some(([dx, dy, dz]) => {
    const there: Place = [x + dx, y + dy, z + dz];
    return grid.thingAt(there)?.[property] || world.growth(there)?.def[property];
  }));
  return unmet && `something ${unmet[1]} ${unmet[0]}`;
}

export function stays(world: World, at: Place, { what, def }: { what: string; def: Thing }): boolean {
  const held = what === BLOCK ? isHeld(world, at, def) : what === GROWTH || supported(world, at);
  return held && !lacks(world, at, { what, def });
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
