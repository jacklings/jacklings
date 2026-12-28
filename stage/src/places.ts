// How a position is told to a jackling and understood from it: on the map, "(3, 4)", or from
// where it stands, "(2 east, 1 north)", which never says where it is.

import { SIDES, type Side } from '@jacklings/record';
import type { Cell } from './sdk.ts';

export interface Places {
  example: string;
  told(from: Cell, cell: Cell): string;
  /** The labels of a column and a row of a drawn map, in the same words as `told`. */
  axes(from: Cell, cell: Cell): [column: string, row: string];
  standing(cell: Cell): string;
  meant(from: Cell, text: string): Cell | undefined;
}

export const onTheMap: Places = {
  example: '"(2, 1)"',
  told: (_from, cell) => `(${cell[0]}, ${cell[1]})`,
  axes: (_from, cell) => [String(cell[0]), String(cell[1])],
  standing: cell => `at (${cell[0]}, ${cell[1]}), `,
  meant(_from, text) {
    const found = text.match(/^\(?\s*(-?\d+)\s*[,;\s]\s*(-?\d+)\s*\)?$/);
    return found ? [Number(found[1]), Number(found[2])] : undefined;
  },
};

export const placesOf = (located: boolean): Places => (located ? onTheMap : fromHere);


export const fromHere: Places = {
  example: '"(2 east, 1 north)"',
  told(from, cell) {
    const dx = cell[0] - from[0], dy = cell[1] - from[1];
    const parts = [dx && `${Math.abs(dx)} ${dx > 0 ? 'east' : 'west'}`, dy && `${Math.abs(dy)} ${dy > 0 ? 'north' : 'south'}`].filter(Boolean);
    return `(${parts.join(', ') || 'here'})`;
  },
  axes(from, cell) {
    const dx = cell[0] - from[0], dy = cell[1] - from[1];
    return [dx ? `${Math.abs(dx)}${dx > 0 ? 'E' : 'W'}` : '0', dy ? `${Math.abs(dy)}${dy > 0 ? 'N' : 'S'}` : '0'];
  },
  standing: () => '',
  meant(from, text) {
    const words = text.trim().replace(/^\(|\)$/g, '').toLowerCase().split(/[\s,;]+|\band\b/).filter(Boolean);
    if (words.join(' ') === 'here') return from;
    let [x, y] = from, steps: number | undefined, any = false;
    for (const word of words) {
      const step = Object.hasOwn(SIDES, word) ? SIDES[word as Side] : undefined;
      if (step) {
        x += step[0] * (steps ?? 1);
        y += step[1] * (steps ?? 1);
        steps = undefined;
        any = true;
      } else if (/^\d+$/.test(word) && steps === undefined) steps = Number(word);
      else return undefined;
    }
    return any && steps === undefined ? [x, y] : undefined;
  },
};
