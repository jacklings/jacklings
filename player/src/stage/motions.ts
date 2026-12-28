// What a shape does by itself, at a moment: how far its joints are turned, shifted and grown, and
// where the smoke and the bees it gives are. Nothing of three.js here.

import type { Shape, Motion, Triple, When } from '@jacklings/looks';
import { SIXTEENTH } from './space.ts';

const HELD_EASES = 3;
export const AWAY = 0.02;
const RESTS = 0.001;
const GOLDEN = 0.618034;
const AXIS = { x: 0, y: 1, z: 2 } as const;

export const beatOf = (seed: number): number => seed * GOLDEN % 1;

/** Whether a When on the thing's facts or its neighbours holds; one on joints is known here. */
export type Holds = (when: When) => boolean;

export interface Moment {
  seconds: number;
  beat: number;
  holds: Holds;
}

export interface Kept { seconds?: number; held: number[] }

export interface Pose { turn: Triple; shift: Triple; size: Triple }

function farAt(motion: Exclude<Motion, { as: 'held' }>, seconds: number, beat: number): number {
  if (motion.as === 'wave') return Math.sin((seconds / motion.every + beat) * Math.PI * 2);
  const over = (seconds + beat * motion.every) % motion.every / motion.lasts;
  if (over >= 1) return 0;
  return motion.as === 'leap' ? Math.sin(Math.PI * over) : 2 * over - 1;
}

/** The joints that move, by a motion of their own or of one they hang on. */
export function movingJoints(shape: Shape): Set<string> {
  const moved = new Set((shape.motions ?? []).map(motion => motion.joint));
  const moves = (joint: string | undefined): boolean => joint !== undefined && (moved.has(joint) || moves(shape.joints?.[joint]?.on));
  return new Set(Object.keys(shape.joints ?? {}).filter(moves));
}

export function posed(motions: readonly Motion[], { seconds, beat, holds }: Moment, kept: Kept): { joints: Map<string, Pose>; moving: boolean } {
  const joints = new Map<string, Pose>(), passed = Math.max(0, seconds - (kept.seconds ?? seconds));
  kept.seconds = seconds;
  let moving = false;
  const of = (joint: string) => joints.get(joint) ?? joints.set(joint, { turn: [0, 0, 0], shift: [0, 0, 0], size: [1, 1, 1] }).get(joint)!;
  const so = (when: When | undefined) => !when || ('away' in when ? Math.hypot(...of(when.away).shift) > AWAY : holds(when));
  const waits = (motion: Motion) => !!motion.when && 'away' in motion.when;
  for (const later of [false, true]) {
    motions.forEach((motion, at) => {
      if (waits(motion) !== later) return;
      let far: number;
      if (motion.as === 'held') {
        const was = kept.held[at] ?? 0, wanted = so(motion.when) ? 1 : 0, next = was + (wanted - was) * Math.min(1, passed * HELD_EASES);
        far = kept.held[at] = !wanted && next < RESTS ? 0 : next;
        moving ||= far > 0 || wanted > 0;
      } else {
        far = so(motion.when) ? farAt(motion, seconds, beat) : 0;
        moving ||= so(motion.when);
      }
      const pose = of(motion.joint), axis = AXIS[motion.axis];
      if (motion.does === 'turns') pose.turn[axis] += far * motion.by * Math.PI / 180;
      else if (motion.does === 'shifts') pose.shift[axis] += far * motion.by * SIXTEENTH;
      else pose.size[axis] *= Math.max(motion.by, 0.01) ** far;
    });
  }
  return { joints, moving };
}

export const SMOKE = { colour: '#d4d4d4', size: [4, 4, 4] as Triple, round: 1.5, every: 2.4, rises: 22 };

export function puffAt(which: number, many: number, seconds: number, seed: number): { at: Triple; size: number } {
  const over = (seconds / SMOKE.every + which / many + seed) % 1;
  return { at: [Math.sin(over * 3 + seed * 9) * 2, over * SMOKE.rises, Math.cos(over * 2 + seed * 5) * 1.5], size: 0.05 + Math.sin(Math.PI * over) * 1.2 };
}

export const BEE = { colour: '#f2c230', stripe: '#26221c', body: [1.6, 1.2, 1.2] as Triple, band: [0.4, 1.3, 1.3] as Triple, circles: 5 };

export function beeAt(which: number, seconds: number, seed: number): { at: Triple; turn: number } {
  const turn = seconds * (2.2 + which * 0.7) + seed * 20 + which * Math.PI;
  return { at: [Math.cos(turn) * BEE.circles, which * 2 + Math.sin(seconds * 6 + which) * 0.8, Math.sin(turn) * BEE.circles], turn: -turn };
}
