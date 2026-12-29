// The notes on the stage, as slips of paper: a button that says how many there are, their list,
// and one read big. A note is a thing with a text; who wrote it is the jackling whose act first gave a thing the same words.

import { button, clock, el } from './dom.ts';
import { icon } from './icons.ts';
import { SECTIONS, type Looks } from '@jacklings/looks';
import type { Playback } from './playback.ts';
import type { Staged } from './staged.ts';

interface Author { who: string; colour?: string; t: number }

const OPENING = 380, CLOSING = 260;
const MOST_WORDS = 1000;

function slip(text: string, by?: Author, when?: Node | null, ...after: (Node | string)[]): HTMLElement {
  const made = el('div', 'slip', el('div', 'text', text), el('div', 'by', ...(by ? [el('b', '', by.who), 'wrote it at', when ?? clock(by.t)] : ['Left by the stage']), ...after));
  if (by?.colour) made.style.setProperty('--place', by.colour);
  return made;
}

function over(from: HTMLElement | DOMRect, to: HTMLElement): string {
  const a = from instanceof DOMRect ? from : from.getBoundingClientRect(), b = to.getBoundingClientRect();
  return `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${a.width / b.width})`;
}

export class Notes {
  readonly toggle = button('notes-button chip');
  readonly list = el('div', 'notes');
  open = false;
  private readonly view: HTMLElement;
  private readonly onMoment: (t: number) => void;
  private written = new Map<string, Author>();
  private read = 0;
  private drawn = '';
  private reading: { cover: HTMLElement; shade: HTMLElement; big: HTMLElement; from: HTMLElement | DOMRect } | null = null;

  constructor(view: HTMLElement, on: { moment(t: number): void; toggled(): void }) {
    this.view = view;
    this.onMoment = on.moment;
    this.list.hidden = true;
    this.toggle.onclick = () => { this.open = !this.open; on.toggled(); };
  }

  get readingOne(): boolean {
    return this.reading !== null;
  }

  clear(): void {
    this.written = new Map();
    this.read = 0;
    this.drawn = '';
    this.close();
  }

  grow(playback: Playback, looks: Looks): void {
    const writings = [looks.jackling, looks.mark, ...Object.values(SECTIONS).flatMap(section => Object.values(looks[section]))].flatMap(look => look.writing ?? []);
    for (; this.read < playback.lines.length; this.read++) {
      const line = playback.lines[this.read]!, facts = line.type === 'enter' ? line.thing : line.type === 'change' ? line.now : {};
      const text = writings.map(fact => facts[fact]).find(value => typeof value === 'string');
      const act = line.type !== 'start' && line.of !== undefined ? playback.lines[line.of] : undefined;
      if (typeof text !== 'string' || act?.type !== 'act' || (line.type !== 'start' && line.secret)) continue;
      const words = text.slice(0, MOST_WORDS);
      if (!this.written.has(words)) this.written.set(words, { who: playback.nameOf(act.who), colour: playback.member(act.who).look.colour, t: act.t });
    }
  }

  draw(staged: Staged, nameOf: (number: number) => string): void {
    const notes = [
      ...staged.items.flatMap(({ at: [x, y], drawn: { writing } }) => (writing === undefined ? [] : [{ where: `lies at (${x}, ${y})`, text: writing }])),
      ...staged.jacklings.flatMap(body => (body.holds?.writing === undefined ? [] : [{ where: `${nameOf(body.id)} holds it`, text: body.holds.writing }])),
    ].map(note => ({ ...note, by: this.written.get(note.text.slice(0, MOST_WORDS)) })).sort((a, c) => (c.by?.t ?? -1) - (a.by?.t ?? -1));
    const key = JSON.stringify([notes, this.open]);
    if (key === this.drawn) return;
    this.drawn = key;
    this.toggle.hidden = !notes.length;
    this.toggle.replaceChildren(icon('sticky-note'), `${notes.length} note${notes.length === 1 ? '' : 's'}`);
    this.toggle.classList.toggle('on', this.open);
    this.list.hidden = !this.open;
    this.list.replaceChildren(...(notes.length ? notes.map(({ text, where, by }) => {
      const when = by ? button('when', 'Go to the moment it was written', clock(by.t)) : null;
      if (when) when.onclick = () => this.onMoment(by!.t);
      const note = slip(text, by, when, '·', where);
      note.firstElementChild!.addEventListener('click', () => this.readBig(text, note));
      return note;
    }) : [el('div', 'empty', 'There are no notes on the stage at this moment.')]));
  }

  readBig(text: string, from: HTMLElement | DOMRect): void {
    this.close();
    const big = slip(text, this.written.get(text)), shade = el('div', 'shade'), cover = el('div', 'reading', shade, big);
    cover.onclick = () => this.close();
    this.view.append(cover);
    this.reading = { cover, shade, big, from };
    shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPENING });
    big.animate([{ transform: over(from, big), opacity: 0.7 }, { transform: 'none', opacity: 1 }], { duration: OPENING, easing: 'cubic-bezier(.2, .9, .3, 1.15)' });
    if (from instanceof HTMLElement) from.style.visibility = 'hidden';
  }

  close(): void {
    if (!this.reading) return;
    const { cover, shade, big, from } = this.reading;
    this.reading = null;
    cover.style.pointerEvents = 'none';
    const back = from instanceof DOMRect || (from.isConnected && from.offsetParent) ? { transform: over(from, big), opacity: 0.7 } : { transform: 'scale(.6)', opacity: 0 };
    shade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLOSING, fill: 'forwards' });
    void big.animate([{ transform: 'none', opacity: 1 }, back], { duration: CLOSING, easing: 'ease-in', fill: 'forwards' }).finished.finally(() => {
      cover.remove();
      if (from instanceof HTMLElement && this.reading?.from !== from) from.style.visibility = '';
    });
  }
}
