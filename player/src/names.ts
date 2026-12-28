// The names jacklings gave, as a viewer sees them: each name of a place, a thing or a jackling once,
// with the jacklings that use it. With `first`, the jackling the viewer follows, its names come first.

import { JACKLING, placeKey, type Position, type ThingState } from '@jacklings/record';
import { isPosition, type Present } from './staged.ts';

export interface Given { text: string; by: number[] }
export interface NamedPlace { at: Position; names: Given[] }
export interface NamesShown {
  places: NamedPlace[];
  jacklings: Map<number, { itself?: string; called: Given[] }>;
}

/** Record writes a place's key and has no reader for it: this one counts only if record writes the same key back. */
function placeOf(key: string): Position | undefined {
  const place = key.split(' ').slice(1).map(Number);
  return isPosition(place) && placeKey(place) === key ? place : undefined;
}

export function namesShown(jacklings: readonly Present[], things: ReadonlyMap<string, ThingState>, first?: number): NamesShown {
  const places = new Map<string, NamedPlace>(), named: NamesShown['jacklings'] = new Map();
  const add = (list: Given[], text: string, by: number) => {
    const given = list.find(one => one.text === text) ?? list[list.push({ text, by: [] }) - 1]!;
    if (!given.by.includes(by)) given.by.push(by);
  };
  const of = (id: number) => named.get(id) ?? named.set(id, { called: [] }).get(id)!;
  const givers = [...jacklings].sort((a, b) => Number(b.id === first) - Number(a.id === first) || a.id - b.id);
  for (const giver of givers) if (giver.name !== undefined) of(giver.id).itself = giver.name;
  for (const giver of givers) {
    for (const [key, text] of Object.entries(giver.names)) {
      const thing = things.get(key);
      if (thing?.what === JACKLING && typeof thing.id === 'number') { add(of(thing.id).called, text, giver.id); continue; }
      const at = thing ? (isPosition(thing.at) ? thing.at : undefined) : placeOf(key);
      if (at) add((places.get(String(at)) ?? places.set(String(at), { at, names: [] }).get(String(at))!).names, text, giver.id);
    }
  }
  return { places: [...places.values()], jacklings: named };
}
