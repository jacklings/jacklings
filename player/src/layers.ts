// What a scene's layers show, sorted for the page by kind: its films, the marks on the timeline, beside the script
// and on each jackling's card, and the tables. Every mark is drawn the same way; no lens is named, and nothing of a
// layer's `data` is read here.

import { filmLayers, modelsOf, wordsShown, type Film, type Framing, type Layer, type Mark, type Table } from '@jacklings/scene';
import type { Line } from '@jacklings/record';

export { filmLayers, modelsOf };

/** Who made a layer, and what its run was focused on, if anything. */
export const cutBy = (layer: Layer): string => (layer.made.model ? `by ${layer.made.model}${focusOf(layer)}` : 'by hand');

const focusOf = (layer: Layer): string => (layer.made.focus ? `, focused on: ${layer.made.focus}` : '');

/** Of each layer whose run was focused, its title and the focus. */
export const focusesOf = (layers: readonly Layer[]): string[] => layers.flatMap(layer => (layer.made.focus ? [`${layer.title}${focusOf(layer)}`] : []));

export const filmTitle = (layer: Layer, at: number): string => `${layer.shows.film?.title ?? `Film ${at + 1}`} · cut ${cutBy(layer)}`;

/** Whether both are what one run of a lens made. */
export const sameFilm = (one: Layer, other: Layer): boolean => one.lens === other.lens && one.made.at === other.made.at;

export const withFilmFirst = <Scene extends { layers: readonly Layer[] }>(scene: Scene, film: Layer | undefined): Scene =>
  (film ? { ...scene, layers: [film, ...scene.layers.filter(layer => layer !== film)] } : scene);

export const marksIn = (layers: readonly Layer[]): Mark[] => layers.flatMap(layer => layer.shows.marks ?? []);

export const marksOn = (marks: readonly Mark[], jackling: number): Mark[] => marks.filter(mark => mark.jackling === jackling);

export interface Tick { t: number; step: number; text: string; jackling?: number }

export function ticksOf(marks: readonly Mark[], lines: readonly Line[], nameOf: (jackling: number) => string): Tick[] {
  return marks.flatMap(({ steps: [step], text, jackling }): Tick[] => {
    const line = lines[step!];
    if (!line) return [];
    return [{ t: line.t, step: step!, text: jackling === undefined ? text : `${nameOf(jackling)}: ${text}`, ...jackling !== undefined && { jackling } }];
  }).sort((a, b) => a.t - b.t);
}

export interface Aside { kind: 'cue' | 'mark'; text: string }

export function asidesOf(marks: readonly Mark[], film: Film | undefined): Map<number, Aside[]> {
  const notes = new Map<number, Aside[]>();
  const note = (step: number, aside: Aside) => void (notes.get(step) ?? notes.set(step, []).get(step)!).push(aside);
  let cards: string[] = [];
  (film?.shots ?? []).forEach((shot, at) => {
    if (shot.shot === 'card') return void cards.push(`CARD “${shot.text}”${shot.sub ? ` · ${shot.sub}` : ''}`);
    for (const card of cards) note(shot.from, { kind: 'cue', text: card });
    cards = [];
    const onOf = (framing: Framing) => (framing.on === undefined ? 'wide' : `${framing.close ? 'close ' : ''}on jackling ${framing.on}`);
    const on = shot.split ? `, split: ${shot.split.map(onOf).join(' | ')}` : shot.on === undefined ? '' : `, ${onOf(shot)}`;
    note(shot.from, { kind: 'cue', text: `SHOT ${at + 1}: to [${shot.to}] in ${shot.seconds}s${on}${shot.voice ? `, with the words of [${shot.voice.step}]` : ''}${wordsShown(shot.words).map(one => ` · ${one.of.role.toUpperCase()} “${one.text}”`).join('')}` });
  });
  for (const { steps: [step], text, jackling } of marks) note(step!, { kind: 'mark', text: jackling === undefined ? text : `jackling ${jackling}: ${text}` });
  return notes;
}

export const tablesOf = (layers: readonly Layer[]): Table[] => layers.flatMap(layer => layer.shows.table ?? []);
