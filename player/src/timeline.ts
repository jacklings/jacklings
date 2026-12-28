// The time slider: how far the scene or its film is, the moments that stand out on it, and going
// to a place on it.

import { highlighted, type Looks } from '@jacklings/looks';
import { answerOf } from '@jacklings/record';
import { spoken } from '@jacklings/scene';
import { clock, el, Drawn } from './dom.ts';
import type { Playback } from './playback.ts';

export interface Moment {
  t: number;
  kind: 'act' | 'death' | 'stage' | 'chapter' | 'layer';
  colour?: string;
  text: string;
}

const SNAP = 8;

/** The moments of the record that stand out. A secret is not marked: the mark would tell it. */
export class RecordMoments {
  list: Moment[] = [];
  private read = 0;
  private unanswered = new Map<number, Moment>();

  clear(): void {
    this.list = [];
    this.read = 0;
    this.unanswered = new Map();
  }

  grow(playback: Playback, looks: Looks): void {
    const { lines } = playback;
    for (const [number, act] of this.unanswered) if (this.answered(act, lines, number)) this.unanswered.delete(number);
    for (; this.read < lines.length; this.read++) {
      const line = lines[this.read]!, part = playback.script[this.read]!, who = part.who;
      if (line.type === 'start' || line.secret) continue;
      const colour = who === undefined ? undefined : playback.member(who).look.colour, name = who === undefined ? '' : playback.nameOf(who);
      if (line.type === 'act' && highlighted(looks, line) && !spoken(line, looks)) {
        const act: Moment = { t: line.t, kind: 'act', colour, text: `${name} · ${line.tool}` };
        this.list.push(act);
        if (!this.answered(act, lines, this.read)) this.unanswered.set(this.read, act);
      } else if (line.type === 'effect' && highlighted(looks, line)) this.list.push({ t: line.t, kind: 'stage', text: line.text ?? line.what });
      else if (who !== undefined && (part.did === 'dies' || part.did === 'exits')) this.list.push({ t: line.t, kind: 'death', colour, text: `${name} ${part.did === 'dies' ? 'died' : 'left'}` });
      else if (part.did === 'begins' || part.did === 'goes on') this.list.push({ t: line.t, kind: 'stage', text: `The ${part.word} ${part.did}` });
      else if (part.did === 'ends') this.list.push({ t: line.t, kind: 'stage', text: 'The scene ends' });
    }
    this.list.sort((one, other) => one.t - other.t);
  }

  private answered(act: Moment, lines: Playback['lines'], number: number): boolean {
    const answer = answerOf(lines, number)?.line.text;
    if (answer !== undefined) act.text += `: ${answer.split('\n')[0]}`;
    return answer !== undefined;
  }
}

export class Timeline {
  readonly node: HTMLElement;
  dragging = false;
  private readonly marks = el('div', 'marks');
  private readonly tip = el('div', 'tip');
  private readonly drawn = new Drawn();
  private length = 1;
  private moments: readonly Moment[] = [];

  constructor(on: { go(t: number): void; chapterAt(t: number): string | undefined; released(): void }) {
    this.tip.hidden = true;
    const node = this.node = el('div', 'timeline', el('div', 'track', el('div', 'played'), this.marks), el('div', 'knob'), this.tip);
    node.setAttribute('role', 'slider');
    node.setAttribute('aria-label', 'Time');
    node.setAttribute('aria-valuemin', '0');
    node.onpointerdown = event => {
      node.setPointerCapture(event.pointerId);
      this.dragging = true;
      node.classList.add('drag');
      const { t, near } = this.pointed(event.clientX);
      on.go(near ? near.t : t);
    };
    node.onpointermove = event => {
      const { t, near, left } = this.pointed(event.clientX), marked = near && !this.dragging;
      if (this.dragging) on.go(t);
      this.tip.replaceChildren(el('b', '', clock(marked ? near.t : t)), marked ? near.text : on.chapterAt(t) ?? '');
      this.tip.style.left = `${Math.max(60, Math.min(node.clientWidth - 60, left))}px`;
      this.tip.hidden = false;
    };
    node.onpointerup = node.onpointercancel = () => { this.dragging = false; node.classList.remove('drag'); on.released(); };
    node.onpointerleave = () => { if (!this.dragging) this.tip.hidden = true; };
  }

  draw(where: number, length: number, moments: readonly Moment[], key: string): void {
    this.length = Math.max(length, 0.001);
    this.moments = moments;
    this.node.style.setProperty('--at', String(Math.min(1, where / this.length)));
    this.node.setAttribute('aria-valuenow', String(Math.round(where)));
    this.drawn.changed('length', String(this.length), () => { this.marks.style.setProperty('--length', String(this.length)); this.node.setAttribute('aria-valuemax', String(Math.round(this.length))); });
    this.drawn.changed('marks', key, () => this.marks.replaceChildren(...moments.map(({ t, kind, colour }) => {
      const tick = el('span', `mark ${kind}`);
      tick.style.setProperty('--t', String(t));
      if (colour) tick.style.setProperty('--place', colour);
      return tick;
    })));
  }

  private pointed(x: number): { t: number; near?: Moment; left: number } {
    const box = this.node.getBoundingClientRect(), left = Math.max(0, Math.min(box.width, x - box.left));
    let near: Moment | undefined, best = SNAP;
    for (const one of this.moments) {
      const off = Math.abs((one.t / this.length) * box.width - left);
      if (off <= best) { best = off; near = one; }
    }
    return { t: (left / box.width) * this.length, near, left };
  }
}
