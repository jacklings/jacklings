// What stands large over the stage for a moment: what the game announces, why a phase begins, and what a mind with
// no body says aloud, as it has nowhere to say it on the stage. What is announced at the same moment comes one after
// the other, to be read.

import { effectOf, type Looks } from '@jacklings/looks';
import { hasBody, isMind, phaseOf, type Line } from '@jacklings/record';
import { spoken } from '@jacklings/scene';
import { el } from './dom.ts';
import { unnamed } from './words.ts';

const FOR = 6.5, IN = 0.25, STANDS = 0.4, GROWS = 0.25, APART = 1.6;

/** `bodiless`: by number, what each mind with no body is called. */
function announced(line: Line, looks: Looks, bodiless: ReadonlyMap<number, string>): string | undefined {
  if (line.type === 'change' && phaseOf(line) !== undefined) return typeof line.now.why === 'string' ? line.now.why : undefined;
  const name = line.type === 'act' ? bodiless.get(line.who) : undefined;
  if (name !== undefined) {
    const said = spoken(line, looks);
    return said ? `${name}: “${unnamed(said.text, name)}”` : undefined;
  }
  return line.type === 'effect' && line.text && effectOf(looks, line)?.shows.some(show => show.shows === 'announces') ? line.text : undefined;
}

export interface Headline { key: number; text: string; since: number; lasts: number }

export class Announcements {
  readonly node = el('div', 'announcement');
  private list: { step: number; at: number; text: string }[] = [];
  private read = 0;
  private bodiless = new Map<number, string>();
  private showing = new Map<number, HTMLElement>();
  private drawn = '';

  constructor() {
    this.node.hidden = true;
  }

  clear(): void {
    this.list = [];
    this.read = 0;
    this.bodiless = new Map();
    this.showing = new Map();
    this.drawn = '';
    this.node.replaceChildren();
  }

  /** A secret is not announced: once it may be seen, its moment is gone. */
  at(lines: readonly Line[], looks: Looks, now: number): Headline[] {
    for (; this.read < lines.length; this.read++) {
      const line = lines[this.read]!, text = line.type === 'start' || line.secret ? undefined : announced(line, looks, this.bodiless);
      if (line.type === 'enter' && isMind(line.thing.what) && !hasBody(line.thing) && typeof line.thing.id === 'number' && typeof line.thing.name === 'string')
        this.bodiless.set(line.thing.id, line.thing.name);
      if (text) this.list.push({ step: this.read, at: Math.max(line.t, (this.list.at(-1)?.at ?? -Infinity) + APART), text });
    }
    return this.list.map(one => ({ key: one.step, text: one.text, since: now - one.at, lasts: FOR }));
  }

  draw(wanted: Headline[]): void {
    const told = wanted.filter(one => one.since >= 0 && one.since < one.lasts), key = told.map(one => one.key).join(' ');
    if (key !== this.drawn) {
      this.drawn = key;
      this.node.hidden = !told.length;
      this.showing = new Map(told.map(one => [one.key, this.showing.get(one.key) ?? el('div', 'told', el('div', '', one.text))]));
      const nodes = [...this.showing.values()];
      for (const node of [...this.node.children]) if (!nodes.includes(node as HTMLElement)) node.remove();
      nodes.forEach((node, at) => { if (this.node.children[at] !== node) this.node.insertBefore(node, this.node.children[at] ?? null); });
    }
    for (const one of told) {
      const going = Math.max(0, (one.since / one.lasts - STANDS) / (1 - STANDS)), words = this.showing.get(one.key)!.firstElementChild as HTMLElement;
      words.style.opacity = String(Math.round(Math.min(1, one.since / IN) * (1 - going) * 100) / 100);
      words.style.scale = String(Math.round((1 + GROWS * going) * 1000) / 1000);
    }
  }
}
