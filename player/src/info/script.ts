// The panel's page with the script: the record line by line, with the film's cues and what the
// layers marked. A click on a line goes there; the line playing now is marked.

import { STAGE, type Did } from '@jacklings/record';
import { el } from '../dom.ts';
import { icon, iconOf } from '../icons.ts';
import { asidesOf, type Aside } from '../layers.ts';
import type { InfoAsks, InfoShown } from './shown.ts';

const HEADS: Record<Aside['kind'], { icon: string; by: string }> = { cue: { icon: 'clapperboard', by: 'Film' }, mark: { icon: 'circle-check', by: 'Mark' } };
const ICONS: Partial<Record<Did, string>> = { thinks: 'brain', writes: 'pencil', 'is told': 'ear', 'is refused': 'ban', changes: 'database', starts: 'play' };

interface Line { step: number; row: HTMLElement }

function box(label: string, title: string, checked: boolean): [HTMLElement, HTMLInputElement] {
  const made = el('label', 'follow', el('input'), label), input = made.firstElementChild as HTMLInputElement;
  made.title = title;
  input.type = 'checkbox';
  input.checked = checked;
  return [made, input];
}

export class Script {
  scrollTo: number | null = null;
  private follows = true;
  private whole = false;
  private made: { key: string; page: HTMLElement; bar: HTMLElement; lines: Line[] } | null = null;
  private now: HTMLElement | null = null;

  page(shown: InfoShown, pane: HTMLElement, asks: InfoAsks): { page: HTMLElement; bar: HTMLElement } {
    const { bundle, playback } = shown, { lines: record, script } = playback, film = shown.film?.shows.film, shots = film?.shots ?? [], revealed = playback.revealed;
    const key = `${bundle.about.id} ${this.whole} ${record.length} ${revealed} ${JSON.stringify([shots, shown.marks])}`;
    this.now = null;
    if (this.made?.key === key) return this.made;
    const asides = asidesOf(shown.marks, film);
    const aside = ({ kind, text }: Aside) => el('div', `aside ${kind}`, el('span', 'by', icon(HEADS[kind].icon), HEADS[kind].by), el('span', '', text));
    const left = (step: number) => shots.length > 0 && !shots.some(shot => shot.shot === 'take' && shot.from <= step && step <= shot.to);
    const [follow, followBox] = box('Follow playback', '', this.follows);
    const lines = script.filter(part => revealed || !part.secret).map((part): Line => {
      const step = part.number, who = part.who, line = record[step]!, shown = iconOf(bundle.looks, line, part.did, ICONS);
      const subject = who !== undefined ? el('b', '', `${playback.nameOf(who)} (#${who})`) : part.thing && part.thing.what !== STAGE.what ? el('b', '', `${part.thing.what} ${part.thing.id}`) : null;
      const text = this.whole || part.did !== 'is told' ? part.text : part.text.split('\n')[0]!;
      const said = [part.did, part.word, part.of !== undefined && `(of ${part.of})`, part.secret && '(secret)'].filter(Boolean).join(' ') + (text ? `: ${text}` : '');
      const row = el('div', `say${left(step) ? ' in-cut' : ''}`,
        el('div', 'what', el('span', 'head', el('span', 'number', String(step)), icon(shown), subject), el('span', 'text', said)),
        ...(asides.get(step) ?? []).map(aside));
      row.title = `${Math.round(part.t)}s into the scene`;
      if (who !== undefined) row.style.setProperty('--who', playback.member(who).look.colour);
      row.onclick = () => { this.follows = followBox.checked = true; asks.moment(step, true); };
      return { step, row };
    });
    for (const [step, list] of asides) if (!lines.some(one => one.step === step)) (lines.findLast(one => one.step < step) ?? lines[0])?.row.append(...list.map(aside));
    const filter = el('input', 'filter');
    filter.type = 'search';
    filter.placeholder = 'Find in the script';
    filter.oninput = () => {
      const wanted = filter.value.trim().toLowerCase();
      for (const { row } of lines) row.hidden = !!wanted && !row.textContent!.toLowerCase().includes(wanted);
    };
    followBox.onchange = () => { this.follows = followBox.checked; asks.redraw(); };
    const [whole, wholeBox] = box('Whole answers', 'All the world answered and told each jackling, not just the first line', this.whole);
    wholeBox.onchange = () => {
      const top = pane.getBoundingClientRect().top, kept = lines.find(one => !one.row.hidden && one.row.getBoundingClientRect().bottom > top);
      const was = kept ? kept.row.getBoundingClientRect().top - top : 0;
      this.whole = wholeBox.checked;
      asks.redraw();
      const now = kept && this.made?.lines.find(one => one.step === kept.step);
      if (now) pane.scrollTop += now.row.getBoundingClientRect().top - top - was;
      this.scrollTo = null;
    };
    const says = el('div', `says${this.whole ? ' whole' : ''}`, ...lines.map(one => one.row));
    for (const by of ['wheel', 'touchmove']) says.addEventListener(by, () => { this.follows = followBox.checked = false; }, { passive: true });
    const bar = el('div', 'bar', filter, follow, whole, el('span', 'muted', `${lines.length} lines · ${shots.length} shots · ${shown.marks.length} marks`));
    this.made = { key, page: el('div', 'script', says), bar, lines };
    return this.made;
  }

  mark(pane: HTMLElement, step: number, scroll: boolean, stays: boolean): void {
    if (!this.made) return;
    const { lines } = this.made;
    let low = 0, high = lines.length - 1, found = -1;
    while (low <= high) { const middle = (low + high) >> 1; if (lines[middle]!.step <= step) { found = middle; low = middle + 1; } else high = middle - 1; }
    const row = lines[found]?.row ?? null, moved = row !== this.now;
    if (moved) {
      this.now?.classList.remove('now');
      row?.classList.add('now');
      this.now = row;
    }
    if (row && this.follows && (moved || scroll) && !stays) this.scrollTo = pane.scrollTop + row.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight / 2;
  }

  ease(pane: HTMLElement, toward: (from: number, to: number, close: number) => number): void {
    if (this.scrollTo === null) return;
    if (!this.follows) { this.scrollTo = null; return; }
    const to = Math.max(0, Math.min(pane.scrollHeight - pane.clientHeight, this.scrollTo)), next = toward(pane.scrollTop, to, 2);
    pane.scrollTop = Math.abs(next - to) < 2 ? to : next;
    if (Math.abs(pane.scrollTop - to) < 2) this.scrollTo = null;
  }
}
