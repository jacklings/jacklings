// A film's credits: who played, on which stage, the crew the film names, who cut it, and last Jacklings; and how long a viewer sits through all of it.

import { MOST_SOLO, reel } from './film.ts';
import { filmLayers, type Layer } from './layer.ts';

export interface Credited { jacklings: readonly { model: string }[]; stage: { card: { title: string } }; layers: readonly Layer[] }

/** Seconds. */
export const CREDITS = { opening: 2.5, portrait: 5, crew: 4, maker: 4, rollLine: 0.8, rollLeast: 6, rollMost: 24 };

/** `film`: the layer of the film the credits are of. */
export function crewOf(scene: Credited, film: Layer | undefined = filmLayers(scene.layers)[0]): [what: string, who: string][] {
  const minds = [...new Set(scene.jacklings.map(one => one.model).filter(Boolean))];
  return [['Played by', minds.join(', ')], ['On the stage', scene.stage.card.title], ...(film?.shows.film?.crew ?? []).map(({ what, who }) => [what, who]),
          ['Film cut by', film ? film.made.model ?? 'hand' : ''], ['Recorded with', 'Jacklings']].filter(([, who]) => who) as [string, string][];
}

export const rollSeconds = (scene: Credited, film: Layer | undefined = filmLayers(scene.layers)[0]): number =>
  Math.min(CREDITS.rollMost, Math.max(CREDITS.rollLeast, CREDITS.rollLine * (scene.jacklings.length + new Set((film?.shows.film?.credits ?? []).flatMap(one => one.group ?? [])).size + crewOf(scene, film).length)));

/** With its credits, in seconds. 0 without a film. */
export function filmSeconds(scene: Credited, film: Layer | undefined = filmLayers(scene.layers)[0]): number {
  const length = reel(film?.shows.film, []).length;
  if (!length) return 0;
  return length + CREDITS.opening + (scene.jacklings.length <= MOST_SOLO ? scene.jacklings.length * CREDITS.portrait + CREDITS.crew : rollSeconds(scene, film)) + CREDITS.maker;
}
