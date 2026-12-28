// For the tests of a stage: plays it on the engine itself, directly, with no AI. The test acts as
// the jacklings and holds the time: `const { act, pass, lines } = played(pond, { seed: 1 })`.

import type { Jackling, StageDefinition, Tool } from '@jacklings/host';
import { chatOf, type ChatLine, type EndedBy, type Line, type Numbered, type ThingState } from '@jacklings/record';
import { Scene, type SceneOptions } from './scene.ts';
import { heldTime } from './time.ts';

export type Playing = Pick<SceneOptions, 'params' | 'seed' | 'began'>;

export interface Played {
  scene: Scene;
  /** The record so far: it grows as the scene goes on. */
  lines: readonly Line[];
  /** As the record says they are now. */
  things(): ReadonlyMap<string, ThingState>;
  /** Those in the world now. */
  present(): Jackling[];
  tools(who: number): Record<string, Tool>;
  /** All its mind reads for the call: the answer, what it had not read yet, and the time left where that is told. */
  act(who: number, tool: string, args?: Record<string, unknown>): Promise<string>;
  /** Its mind ends its turn: it rests, and is told its senses later. */
  rest(who: number): void;
  /** What a jackling was told and what it thought, wrote and did, by the record. */
  chatOf(who: number): Numbered<ChatLine>[];
  /** What a resting jackling's mind was told since it was last asked. */
  heard(who: number): string[];
  /** All that is due happens at its time, at once. */
  pass(seconds: number): void;
  /** Lets tools that answer later, and waits, come to their answers. */
  settled(): Promise<void>;
  /** By hand: the phase it is in ends; after the last, the scene. */
  stop(): void;
  /** The kind of the phase it is in. */
  phase(): string | undefined;
  /** Why and how the scene ended, once it has. */
  ended(): { why: string; by: EndedBy } | null;
}

const BEGAN = Date.UTC(2026, 0, 1, 12);

export function played(definition: StageDefinition, playing: Playing = {}): Played {
  const time = heldTime(), scene = new Scene(definition, { seed: 1, began: BEGAN, ...playing, time }), told = new Map<number, string[]>();
  scene.listeners.push({ told: (jackling, text) => void told.set(jackling.id, [...told.get(jackling.id) ?? [], text]) });
  scene.start();
  time.pass(0);
  return {
    scene, lines: scene.lines,
    things: () => scene.things,
    present: () => scene.present(),
    tools: who => scene.tools(who),
    act: (who, tool, args = {}) => scene.act(who, tool, args),
    rest: who => scene.stopped(who),
    chatOf: who => chatOf(scene.lines, who),
    heard: who => told.get(who)?.splice(0) ?? [],
    pass: seconds => time.pass(seconds),
    settled: () => new Promise(resolve => setImmediate(resolve)),
    stop: () => scene.stop(),
    phase: () => scene.phase(),
    ended: () => scene.ended,
  };
}
