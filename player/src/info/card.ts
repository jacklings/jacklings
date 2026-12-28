// A jackling's card: its name, its AI, what became of it, the tokens it used, and the marks on it, each a chip that
// goes to where it points.

import type { JacklingShown } from '../jacklings.ts';
import { button, el } from '../dom.ts';
import { marksOn } from '../layers.ts';
import { usageText, type InfoAsks, type InfoShown, type Used } from './shown.ts';

const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most)}…` : text);

export function card(jackling: JacklingShown, usage: readonly Used[], shown: InfoShown, asks: InfoAsks): HTMLElement {
  const chips = marksOn(shown.marks, jackling.number).map(mark => {
    const chip = button('chip', mark.text, cut(mark.text, 40));
    chip.onclick = () => asks.moment(mark.steps[0]!);
    return chip;
  });
  const box = el('div', 'jackling',
    el('div', 'head', el('b', '', jackling.name), el('span', 'mind', jackling.model), jackling.gone ? el('span', 'fate', jackling.gone) : null),
    usage.length ? el('div', 'used', usageText(usage)) : null,
    el('div', 'did', ...chips.length ? chips : [el('span', 'muted', '–')]));
  box.style.setProperty('--who', jackling.look.colour);
  return box;
}
