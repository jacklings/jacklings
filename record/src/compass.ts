// The compass of a stage, in steps on its grid: east is +x, north is +y.

/** The four sides of a cell. */
export const SIDES = { north: [0, 1], east: [1, 0], south: [0, -1], west: [-1, 0] } as const;
export type Side = keyof typeof SIDES;

/** The eight ways, round the compass from north. */
export const WAYS = { north: SIDES.north, 'north-east': [1, 1], east: SIDES.east, 'south-east': [1, -1], south: SIDES.south, 'south-west': [-1, -1], west: SIDES.west, 'north-west': [-1, 1] } as const;
export type Way = keyof typeof WAYS;

const round = <Name extends string>(names: readonly Name[], dx: number, dy: number): Name =>
  names[(Math.round(Math.atan2(dx, dy) / (2 * Math.PI / names.length)) + names.length) % names.length]!;

/** Of the eight ways, the nearest to a step of dx east and dy north. */
export const wayOf = (dx: number, dy: number): Way => round(Object.keys(WAYS) as Way[], dx, dy);
/** Of the four sides, the nearest to a step of dx east and dy north. */
export const sideOf = (dx: number, dy: number): Side => round(Object.keys(SIDES) as Side[], dx, dy);
