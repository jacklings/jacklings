// The blocks of the start line, as sections of the grid: each a palette and runs of entries in it.

import { BLOCK, type Palette, type Position, type Section, type ThingState } from './record.ts';

export const SIDE = 16;

const STRUCTURE = new Set(['what', 'kind', 'at', 'turn', 'tilt']);

function paletteOf(block: ThingState): Palette {
  const facts = Object.fromEntries(Object.entries(block).filter(([name]) => !STRUCTURE.has(name)));
  return [block.kind ?? '', block.turn ?? 0, block.tilt ?? 0, ...Object.keys(facts).length ? [facts] : []] as Palette;
}

const placeIn = ([x, y, z]: Position): number => x + SIDE * y + SIDE * SIDE * z;

/** Blocks in the grid, as the start line keeps them. */
export function sectioned(blocks: readonly ThingState[]): Section[] {
  const sections = new Map<string, { at: Position; palette: Palette[]; entries: Map<string, number>; cells: number[] }>();
  for (const block of blocks) {
    const [x, y, z] = block.at!, at: Position = [Math.floor(x / SIDE), Math.floor(y / SIDE), Math.floor(z / SIDE)];
    let section = sections.get(String(at));
    if (!section) sections.set(String(at), section = { at, palette: [], entries: new Map(), cells: new Array(SIDE ** 3).fill(0) });
    const entry = paletteOf(block), key = JSON.stringify(entry);
    if (!section.entries.has(key)) section.entries.set(key, section.palette.push(entry));
    section.cells[placeIn([x - at[0] * SIDE, y - at[1] * SIDE, z - at[2] * SIDE])] = section.entries.get(key)!;
  }
  return [...sections.values()].map(({ at, palette, cells }) => {
    const runs: number[] = [];
    for (const entry of cells) {
      if (runs.length && runs.at(-1) === entry) runs[runs.length - 2]!++;
      else runs.push(1, entry);
    }
    return { at, palette, blocks: runs };
  });
}

/** The blocks of the start line, each as a thing. */
export function blocksOf(sections: readonly Section[]): ThingState[] {
  const blocks: ThingState[] = [];
  for (const { at, palette, blocks: runs } of sections) {
    for (let run = 0, place = 0; run < runs.length; run += 2) {
      const count = runs[run]!, entry = runs[run + 1]!;
      for (let one = 0; one < count; one++, place++) {
        if (!entry) continue;
        const [kind, turn, tilt, facts] = palette[entry - 1]!;
        const x = place % SIDE, y = Math.floor(place / SIDE) % SIDE, z = Math.floor(place / SIDE / SIDE);
        blocks.push({ ...facts, what: BLOCK, kind, at: [at[0] * SIDE + x, at[1] * SIDE + y, at[2] * SIDE + z], ...turn && { turn }, ...tilt && { tilt } });
      }
    }
  }
  return blocks;
}
