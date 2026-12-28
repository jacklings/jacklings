// A shape: straight boxes with rounded edges, in sixteenths of a block, in three.js axes (+x east, +y up, -z north).
// Placed from a block's cell middle (floor at y = -8), an item's own middle, the ground under a creature, which looks along +z.

import type { Side } from '@jacklings/record';

export type Triple = [x: number, y: number, z: number];
export const AXES = ['x', 'y', 'z'] as const;
export type Axis = typeof AXES[number];


/** While a fact of the thing is set (to at least `least`), while a joint is off its place, or while a block of the same kind is on that side of the shape: east is +x, and the side turns with the thing as its parts do. */
export type When = { is: string; least?: number } | { away: string } | { beside: Side };

export interface Part {
  size: Triple;
  at: Triple;
  /** Its own colour; else the kind's. */
  colour?: string;
  /** Lighter or darker than its colour, from -1 to 1. */
  light?: number;
  glows?: true;
  /** How round its edges are; usually a fifth of its shortest side. */
  round?: number;
  /** The joint it hangs on: `at` is from there. */
  joint?: string;
  shows?: 'clock';
  /** Shown only while it holds. */
  when?: When;
}

export interface Joint {
  at: Triple;
  /** The joint it hangs on itself. */
  on?: string;
}

/** Turns by degrees about an axis, shifts by sixteenths along it, grows by times its size along it. */
export const MOTIONS = ['turns', 'shifts', 'grows'] as const;
/** What comes out of a shape. How each looks is the player's. */
export const GIVEN = ['smoke', 'swarm'] as const;

/** A joint moves, as far as `by` at its most. Ambient: it means nothing, and runs always or while `when` holds. */
export type Motion = { joint: string; does: typeof MOTIONS[number]; axis: Axis; by: number } & (
  /** Back and forth without end, once `every` so many seconds. */
  | { as: 'wave'; every: number; when?: When }
  /** Once `every` so many seconds, for as long as it `lasts`: a leap there and back, or a sweep from minus `by` to `by`. */
  | { as: 'leap' | 'sweep'; every: number; lasts: number; when?: When }
  /** There for as long as `when` holds, and back. */
  | { as: 'held'; when: When });

/** Comes out of the shape at `from`, `many` at a time. */
export interface Gives { gives: typeof GIVEN[number]; from: Triple; many: number; colour?: string; when?: When }

export interface Shape {
  parts: Part[];
  joints?: Record<string, Joint>;
  motions?: Motion[];
  gives?: Gives[];
  /** How it goes from place to place: it leaps `hops` sixteenths high with every step. Without: it glides. */
  walks?: { hops: number };
  /** Its colour where no kind gives one: a tool in a hand. */
  colour?: string;
}

export const box = (size: Triple, at: Triple = [0, 0, 0], more: Omit<Part, 'size' | 'at'> = {}): Part => ({ size, at, ...more });

export const shape = (parts: Part[], more: Omit<Shape, 'parts'> = {}): Shape => ({ parts, ...more });
