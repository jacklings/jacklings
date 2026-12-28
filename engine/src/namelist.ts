// Drawing a name of the list (@jacklings/host's NAMES) for a jackling the params do not name.

import { NAMES } from '@jacklings/host';

/** A name of the list nobody has, by the scene's chance: one whose first letter nobody's begins with, if there is one. With all taken, the list goes round again, numbered. */
export function drawName(random: () => number, taken: readonly string[]): string {
  for (let round = 1; ; round++) {
    const free = NAMES.map(name => (round === 1 ? name : `${name} ${round}`)).filter(name => !taken.includes(name));
    const fresh = free.filter(name => !taken.some(other => other[0] === name[0])), from = fresh.length ? fresh : free;
    if (from.length) return from[Math.floor(random() * from.length)]!;
  }
}
