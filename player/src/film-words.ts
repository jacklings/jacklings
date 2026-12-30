// A film's words over the stage: its cards, the place of a quote whose jackling is not in the picture, a take's words on screen one after another, a
// jackling's name and role where the film first shows it, and the credits after its last shot, as the film gives them.

import { type Bundle, crewOf, memberOf, named, wordsTimed, type Film, type Layer, type OnScreen, type Timed, type WordEffect } from '@jacklings/scene';
import type { Billed } from './jacklings.ts';
import { Drawn, el } from './dom.ts';
import { withFilmFirst } from './layers.ts';
import { farewell, type By } from './maker.ts';
import { moved } from './motion.ts';
import type { Credit } from './screening.ts';

const INTRODUCED_FOR = 4;
/** Seconds words on screen take to come in, and to go. Letters typed a second at least; typing takes at most half
 *  of the words' time. */
const IN = 0.6, OUT = 0.35, TYPED = 28;

export interface Screened {
  bundle: Bundle;
  by: By | undefined;
  layer: Layer | undefined;
  film: Film | undefined;
  starring: readonly Billed[];
  shot: Timed | undefined;
  at: number;
  since: number;
  credit: Credit | undefined;
  met: number | undefined;
}

export class FilmWords {
  readonly card = el('div', 'card');
  readonly caption = el('div', 'caption');
  /** Where a quote goes whose jackling is not in the picture: the theatre puts it there. */
  readonly below = el('div', 'quote');
  readonly introduction = el('div', 'introduction');
  /** Words on screen over the whole frame; narration goes under the quote. */
  readonly over = el('div', 'words');
  private readonly narration = el('div', 'said');
  beside = 0;
  private readonly drawn = new Drawn();

  constructor() {
    this.card.hidden = this.introduction.hidden = true;
    this.caption.append(this.below, this.narration);
  }

  clear(): void {
    this.drawn.forget();
  }

  draw({ bundle, by, layer, film, starring, shot, at, since, credit, met }: Screened): boolean {
    const card = shot?.shot === 'card' ? shot : undefined, take = shot?.shot === 'take' ? shot : undefined;
    const nameOf = (number: number) => memberOf(bundle.jacklings, number).name, colourOf = (number: number) => starring.find(one => one.number === number)?.look.colour ?? '';
    let anew = false;
    this.drawn.changed('card', card || credit ? String(at) : '', () => {
      this.card.hidden = !(card || credit);
      this.card.className = `card${credit ? ` ${credit.kind}` : ''}`;
      this.card.replaceChildren(...credit ? credits(credit, bundle, by, layer, starring) : card ? [el('b', '', card.text), card.sub ? el('span', '', card.sub) : ''] : []);
      const who = credit?.kind === 'portrait' ? this.card.querySelector<HTMLElement>('.who') : null;
      this.beside = who && this.card.clientWidth ? 1 - who.offsetLeft / this.card.clientWidth : 0;
      anew = true;
    });
    if (credit?.kind === 'roll' && shot) this.card.style.setProperty('--along', String(Math.min(1, Math.max(0, since / (shot.end - shot.start)))));
    if (credit?.kind === 'maker' && shot) moved(this.card.firstElementChild as HTMLElement, since, shot.end - shot.start, true);
    const timed = take && shot ? wordsTimed(take.words, shot.end - shot.start) : [], showing = timed.findLast(one => one.from <= since);
    const narrated = showing?.of.role === 'narration';
    this.drawn.changed('words', showing ? `${at} ${timed.indexOf(showing)}` : '', () => {
      this.over.replaceChildren();
      this.narration.replaceChildren();
      if (!showing) return;
      (narrated ? this.narration : this.over).append(shownNode(showing));
    });
    const node = (narrated ? this.narration : this.over).firstElementChild as HTMLElement | null;
    if (showing && node) comes(node, showing.effect, showing.text, since - showing.from, showing.to - showing.from);
    const introducing = met !== undefined && since < INTRODUCED_FOR;
    this.drawn.changed('introduction', introducing ? String(at) : '', () => {
      this.introduction.hidden = !introducing;
      if (!introducing) return;
      const role = film?.credits?.find(note => note.jackling === met)?.role;
      this.introduction.replaceChildren(el('b', '', nameOf(met)), role ? el('span', '', role) : '');
      this.introduction.style.setProperty('--place', colourOf(met));
    });
    return anew;
  }
}

/** Words on screen, as they are drawn: by their role and their effect. */
export const shownNode = ({ of, text, effect }: { of: Pick<OnScreen, 'role' | 'at'>; text: string; effect: WordEffect }): HTMLElement =>
  el('div', `shown ${of.role} ${effect}${of.role === 'caption' ? ` ${of.at ?? 'corner'}` : ''}`, el('span', 'text', text), el('span', 'rest'));

/** Words on screen `t` seconds after they came, of the `span` they show for, as their effect brings them in. */
export function comes(node: HTMLElement, effect: WordEffect, text: string, t: number, span: number): void {
  const going = Math.min(1, Math.max(0, (span - t) / OUT)), into = Math.min(1, t / IN), eased = 1 - (1 - into) ** 3;
  const [opacity, transform] = {
    fade: [into * going, ''],
    type: [going, ''],
    zoom: [Math.min(1, t / (IN / 2)) * going, `scale(${0.4 + 0.6 * eased})`],
    punch: [going, `scale(${1 + 0.6 * (1 - Math.min(1, t / 0.14)) ** 2})`],
    crawl: [Math.min(1, t / IN) * Math.min(1, (1 - t / span) * 4), `perspective(60cqw) rotateX(34deg) translateY(${Math.round((0.6 - 1.6 * Math.min(1, t / span)) * 1000) / 10}%)`],
  }[effect] as [number, string];
  node.style.opacity = String(Math.round(opacity * 100) / 100);
  node.style.transform = transform;
  if (effect !== 'type') return;
  const typed = Math.min(text.length, Math.floor(t * Math.max(TYPED, text.length / (span / 2))));
  const [shown, rest] = [node.firstElementChild!, node.lastElementChild!];
  if (shown.textContent!.length !== typed) {
    shown.textContent = text.slice(0, typed);
    rest.textContent = text.slice(typed);
  }
}

function credits(credit: Credit, bundle: Bundle, by: By | undefined, layer: Layer | undefined, starring: readonly Billed[]): HTMLElement[] {
  const crew = () => el('dl', 'crew', ...crewOf(withFilmFirst(bundle, layer)).flatMap(([what, who]) => [el('dt', '', what), el('dd', '', who)]));
  const byline = (one: Billed) => el('small', '', [one.model, one.gone].filter(Boolean).join(' · '));
  if (credit.kind === 'opening') return [el('b', '', 'Starring'), el('span', '', named(bundle.about, withFilmFirst(bundle, layer).layers))];
  if (credit.kind === 'crew') return [crew()];
  if (credit.kind === 'maker') return [farewell(by)];
  if (credit.kind === 'roll') {
    const groups = [...new Set(starring.map(one => one.note?.group ?? ''))].sort((a, b) => Number(!a) - Number(!b));
    return [el('div', 'roll', ...groups.flatMap(group => [group ? el('h3', '', group) : '', ...starring.filter(one => (one.note?.group ?? '') === group).map(one => {
      const row = el('p', 'member', el('b', '', one.name), one.note?.role ? el('span', '', one.note.role) : '', byline(one));
      row.style.setProperty('--place', one.look.colour);
      return row;
    })]), crew())];
  }
  const one = starring.find(found => found.number === credit.jackling);
  if (!one) return [];
  const did = one.note?.did ?? [];
  const who = el('div', 'who', el('b', '', one.name), one.note?.role ? el('span', 'role', one.note.role) : '', byline(one), did.length ? el('span', 'did', did.join(' · ')) : '');
  who.style.setProperty('--place', one.look.colour);
  return [who];
}
