// The conversation over the stage: a row for what a jackling thinks, says and writes, for what it
// does that stands out, and for what the game announces. Scrolling over the rows moves the scene.

import { COMPACTED, spoken } from '@jacklings/scene';
import { effectOf, highlighted, type Icon, type Looks } from '@jacklings/looks';
import { answerOf, type Line } from '@jacklings/record';
import { el, type Content } from './dom.ts';
import { EVENTS, icon, iconOf } from './icons.ts';
import type { Playback } from './playback.ts';
import { unnamed } from './words.ts';

const LINGER = 30, FADING = 3;
const MOST_ROWS = 14;
const STEP_PIXELS = 40;
const READ_CHARS = 25, READ_ROW = 0.5, READ_MOST = 4, SKIMMED = 0.5;

/** `secret`: shown once all is revealed. */
export interface Row { t: number; number: number; node: HTMLElement; read: number; secret: boolean }

export class Conversation {
  readonly side = el('section', 'side closed');
  rows: Row[] = [];
  private at = NaN;
  private times: number[] = [];
  private read = 0;
  private readonly unanswered = new Map<number, HTMLElement>();

  constructor(view: HTMLElement, onRows: (by: number) => void) {
    const { side } = this;
    side.setAttribute('aria-label', 'What the jacklings think and say, as it happens');
    view.addEventListener('wheel', event => {
      const first = side.querySelector<HTMLElement>('.step.on'), box = side.getBoundingClientRect();
      if (this.closed || !first) return;
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < first.getBoundingClientRect().top || event.clientY > box.bottom) return;
      event.preventDefault();
      event.stopPropagation();
      onRows((event.deltaMode === 1 ? event.deltaY * STEP_PIXELS : event.deltaY) / STEP_PIXELS);
    }, { capture: true, passive: false });
    let dragFrom: number | null = null;
    side.addEventListener('pointerdown', event => {
      if (!(event.target as HTMLElement).closest('.step')) return;
      side.setPointerCapture(event.pointerId);
      dragFrom = event.clientY;
    });
    side.addEventListener('pointermove', event => {
      if (dragFrom === null) return;
      onRows((dragFrom - event.clientY) / STEP_PIXELS);
      dragFrom = event.clientY;
    });
    for (const over of ['pointerup', 'pointercancel']) side.addEventListener(over, () => { dragFrom = null; });
  }

  get closed(): boolean {
    return this.side.classList.contains('closed');
  }

  clear(): void {
    this.rows = [];
    this.times = [];
    this.read = 0;
    this.unanswered.clear();
    this.at = NaN;
    this.side.replaceChildren();
  }

  /** `compacted`: by line, the jacklings whose minds summarised their conversation after it. */
  grow(playback: Playback, looks: Looks, gists: Record<number, string>, compacted: ReadonlyMap<number, readonly number[]>): void {
    const added: HTMLElement[] = [], lines = playback.lines;
    const add = (t: number, number: number, node: HTMLElement, secret = false) => {
      const length = (node.querySelector('.text .gist') ?? node.querySelector('.text'))?.textContent?.length ?? 0;
      this.rows.push({ t, number, node, secret, read: Math.min(READ_MOST, READ_ROW + length / READ_CHARS) * (node.classList.contains('think') ? SKIMMED : 1) });
      if (!(this.times.at(-1)! >= t)) this.times.push(t);
      added.push(node);
    };
    for (const [number, text] of this.unanswered) {
      const answer = answerOf(lines, number)?.line.text;
      if (answer !== undefined) { text.append(answer.split('\n')[0]!); this.unanswered.delete(number); }
    }
    for (; this.read < lines.length; this.read++) {
      const number = this.read, line = lines[number]!;
      const node = row(line, number, playback, looks, gists[number]);
      if (node) add(line.t, number, node, line.type !== 'start' && !!line.secret);
      if (node && line.type === 'act' && node.classList.contains('act') && !answerOf(lines, number)) this.unanswered.set(number, node.querySelector('.text .whole') ?? node.querySelector('.text')!);
      for (const who of compacted.get(number) ?? []) add(line.t, number, remembersLess(who, playback));
    }
    if (added.length) this.side.append(...added);
  }

  reading(after: number, until: number): number {
    let low = 0, high = this.rows.length, sum = 0;
    while (low < high) { const middle = (low + high) >> 1; if (this.rows[middle]!.t <= after) low = middle + 1; else high = middle; }
    for (let at = low; at < this.rows.length && this.rows[at]!.t <= until; at++) sum += this.rows[at]!.read;
    return sum;
  }

  /** `revealed`: whether secrets are told at the moment. */
  draw(now: number, whole: number, playing: boolean, speed: number, revealed: boolean): void {
    const still = !playing, linger = still ? Infinity : LINGER * speed, fading = FADING * speed;
    const times = this.stops(whole), at = isNaN(this.at) ? this.wanted(now, times) : this.at;
    const full = Math.floor(at + 1e-6), part = at - full;
    const upTo = times[full] ?? -Infinity, coming = part > 1e-3 ? times[full + 1] ?? NaN : NaN;
    let shownRows = 0, height = 0;
    for (let i = this.rows.length - 1; i >= 0; i--) {
      const { t, node, secret } = this.rows[i]!, age = now - t;
      const on = (!secret || revealed) && (t === coming || (t <= upTo && age < linger && shownRows < MOST_ROWS));
      if (on && t !== coming) shownRows++;
      const opacity = on && !still ? String(Math.round(Math.min(1, (linger - age) / fading) * 20) / 20) : '';
      if (node.classList.contains('on') !== on) node.classList.toggle('on', on);
      if (node.style.opacity !== opacity) node.style.opacity = opacity;
      if (on && t === coming) height += node.offsetHeight + (parseFloat(getComputedStyle(this.side).rowGap) || 0);
    }
    this.side.classList.toggle('still', still);
    const shift = `${Math.round((1 - part) * height * 10) / 10}px`;
    if (this.side.style.getPropertyValue('--shift') !== shift) this.side.style.setProperty('--shift', shift);
  }

  ease(now: number, whole: number, toward: (from: number, to: number, close: number) => number): boolean {
    const times = this.stops(whole), want = this.wanted(now, times);
    const next = toward(isNaN(this.at) ? want : Math.max(want - MOST_ROWS, Math.min(want + MOST_ROWS, this.at)), want, 0.002);
    if (next === this.at) return false;
    this.at = next;
    return true;
  }

  moved(from: number, by: number, whole: number): number | undefined {
    const times = this.stops(whole);
    if (times.length < 2) return undefined;
    const to = Math.max(0, Math.min(times.length - 1, rowAt(from, times) + by)), j = Math.min(times.length - 2, Math.floor(to));
    return times[j]! + (to - j) * (times[j + 1]! - times[j]!);
  }

  private stops(whole: number): number[] {
    const times = this.times[0] === 0 ? [...this.times] : [0, ...this.times];
    if (whole > times.at(-1)!) times.push(whole);
    return times;
  }

  private wanted(now: number, times: number[]): number {
    return Math.min(rowAt(now, times), this.times.length ? times.lastIndexOf(this.times.at(-1)!) : 0);
  }
}

function rowAt(t: number, times: number[]): number {
  if (times.length < 2) return 0;
  let low = 0, high = times.length - 2;
  while (low < high) { const middle = (low + high + 1) >> 1; if (times[middle]! <= t) low = middle; else high = middle - 1; }
  return low + Math.min(1, Math.max(0, (t - times[low]!) / (times[low + 1]! - times[low]!)));
}

function step(kind: string, shown: Icon, label: string, ...content: Content[]): HTMLElement {
  return el('div', `step ${kind}`, el('div', 'label', icon(shown), label), ...content);
}

function row(line: Line, number: number, playback: Playback, looks: Looks, gist: string | undefined): HTMLElement | null {
  const part = playback.script[number]!, jackling = part.who, who = jackling === undefined ? '' : playback.nameOf(jackling);
  const made = (kind: string, label: string, ...content: Content[]) => {
    const node = step(kind, iconOf(looks, line, part.did), label, ...content);
    if (jackling !== undefined) node.style.setProperty('--place', playback.member(jackling).look.colour);
    return node;
  };
  const text = (words: unknown) => (gist === undefined ? el('div', 'text', String(words))
    : el('div', 'text gisted', Object.assign(el('span', 'gist', el('span', 'mark', '≈'), gist), { title: 'In a few words, not its own. Pause or point at it for what was said.' }), el('span', 'whole', String(words))));
  if (part.did === 'begins' || part.did === 'goes on') return made('stop', `The ${part.word} ${part.did}`, text(part.text));
  if (part.did === 'ends') return made('stop', 'The scene ends', text(part.text));
  if (line.type === 'think') return made('think', `${who} thinks`, text(unnamed(line.text, who)));
  if (line.type === 'write') return made('think', `${who} writes · nobody reads it`, text(unnamed(line.text, who)));
  if (line.type === 'act') {
    const said = spoken(line, looks);
    if (said?.kind === 'says') return made('say', `${who} ${said.loudness === 'whisper' ? 'whispers' : said.loudness === 'shout' ? 'shouts' : 'says'}`, text(unnamed(said.text, who)));
    if (said?.kind === 'answers') return made('say', `${who} answers`, text(unnamed(said.text, who)));
    if (!highlighted(looks, line)) return null;
    const answer = answerOf(playback.lines, number)?.line;
    return made('act', `${who} · ${line.tool}${answer?.refused ? ' · refused' : ''}`, text(answer?.text.split('\n')[0] ?? ''));
  }
  if (line.type === 'effect') {
    const announces = line.text && effectOf(looks, line)?.shows.some(show => show.shows === 'announces');
    return announces ? made('stop', 'The game', text(line.text)) : null;
  }
  if (jackling === undefined) return null;
  if (part.did === 'enters') return made('wake', `${who} ${playback.script.some(other => other.number < number && other.who === jackling && other.did === 'enters') ? 'comes back' : 'wakes up'}`);
  if (part.did === 'dies') return made('death', `${who} died`, ...line.type === 'change' && typeof line.now.why === 'string' ? [text(line.now.why)] : []);
  if (part.did === 'exits') return made('death', `${who} has left`);
  return null;
}

function remembersLess(who: number, playback: Playback): HTMLElement {
  const node = step('think', EVENTS.compacted, `${playback.nameOf(who)} remembers less`, COMPACTED);
  node.style.setProperty('--place', playback.member(who).look.colour);
  return node;
}
