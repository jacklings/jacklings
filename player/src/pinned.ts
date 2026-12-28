// What a stage pins over the scene for whoever watches: facts of its own, each under its label, as they are at the
// moment shown. A fact that is no text and no number, or is empty, is not shown.

import type { Looks } from '@jacklings/looks';
import { STAGE, thingOf, type ThingState } from '@jacklings/record';
import { el } from './dom.ts';

export interface Pin { label: string; value: string }

const said = (fact: unknown): string =>
  (typeof fact === 'string' ? fact.trim() : typeof fact === 'number' && Number.isFinite(fact) ? String(Math.round(fact * 100) / 100) : '');

export function pinsAt(looks: Looks, things: ReadonlyMap<string, ThingState>): Pin[] {
  const stage = thingOf(things, STAGE);
  return (looks.stage.pinned ?? []).map(({ fact, label }) => ({ label, value: said(stage?.[fact]) })).filter(pin => pin.value);
}

export class Pinned {
  readonly node = el('div', 'pinned');
  private shown = new Map<string, { value: string; node: HTMLElement }>();

  /** One that changes comes anew; the others stay as they are. */
  draw(pins: readonly Pin[]): void {
    const before = this.shown;
    this.shown = new Map(pins.map(({ label, value }) => {
      const was = before.get(label);
      if (was?.value === value) return [label, was];
      const node = el('div', 'pin', el('span', '', label), ' ', el('b', '', value));
      node.title = `${label}: ${value}`;
      return [label, { value, node }];
    }));
    const nodes = [...this.shown.values()].map(one => one.node);
    if (nodes.length !== this.node.childElementCount || nodes.some((node, at) => node !== this.node.children[at])) this.node.replaceChildren(...nodes);
  }
}
