// What a body can do: a few numbers that verbs read, instead of numbers of their own.

import type { Option } from './sdk.ts';

export interface Abilities {
  /** How far it sees, in steps: from higher up, as much further. */
  readonly sees: number;
  /** How far it hears somebody talk or walk, in steps. */
  readonly hears: number;
  /** How many levels it reaches up and down from its feet. */
  readonly reaches: number;
  /** How high and far it jumps. */
  readonly jumps: number;
  /** How many levels it walks up in a step. */
  readonly climbs: number;
  /** The most power it throws with. */
  readonly throws: number;
}
export type Ability = keyof Abilities;

/** What a body can do where nobody says otherwise. */
export const ABILITIES: Abilities = { sees: 3, hears: 5, reaches: 2, jumps: 2, climbs: 0, throws: 10 };

/** Abilities as a stage, a role or a creature sets them: those left out are as they are without it. */
export type Able = { readonly [Name in Ability]?: Option<number> };

export const isAbility = (name: PropertyKey): name is Ability => Object.hasOwn(ABILITIES, name);

export function checkedAbility(name: string, value: unknown): number {
  if (!isAbility(name)) throw new Error(`There is no ability "${name}": there are ${Object.keys(ABILITIES).join(', ')}.`);
  if (!(Number.isInteger(value) && (value as number) >= 0)) throw new Error(`The ability "${name}" is ${String(value)}: it is a whole number, 0 or more.`);
  return value as number;
}

/** What one can do who is `able` so: of each ability, the last that says it counts. */
export function abilitiesOf(option: (value: Option<number>) => number, ...able: (Able | undefined)[]): Abilities {
  const said = able.flatMap(one => Object.entries(one ?? {})).filter(([, value]) => value !== undefined);
  return { ...ABILITIES, ...Object.fromEntries(said.map(([name, value]) => [name, checkedAbility(name, option(value))])) };
}
