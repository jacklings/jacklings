// What the panel about a scene is drawn from, and what it can ask for.

import type { About, Bundle, Layer, Mark, Usage } from '@jacklings/scene';
import type { Billed, JacklingShown } from '../jacklings.ts';
import type { Playback } from '../playback.ts';

/** `status`: under the scene's name. `review`: beside the line on the AIs that made something of it. `actions`: buttons at its end. */
export type More = (about: About) => { status?: Node | null; review?: Node | null; actions?: (Node | null)[] };

export interface InfoShown {
  bundle: Bundle;
  playback: Playback;
  jacklings: JacklingShown[];
  starring: Billed[];
  marks: Mark[];
  film: Layer | undefined;
  filmSeconds: number;
  goal: number;
  more?: More;
}

export interface InfoAsks {
  moment(step: number, clicked?: boolean): void;
  redraw(): void;
}

export type Used = Usage & { number: number };

const tokens = (count: number) => (count >= 1e6 ? `${(count / 1e6).toFixed(1)}M` : count >= 1e3 ? `${Math.round(count / 1e3)}k` : String(count));

export function usageText(all: readonly Usage[]): string {
  const read = all.reduce((sum, usage) => sum + usage.input + usage.cached, 0), written = all.reduce((sum, usage) => sum + usage.output, 0);
  return `${tokens(read)} read · ${tokens(written)} written`;
}

