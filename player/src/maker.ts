// Who makes the scenes possible: Jacklings, its mark and its name, as the player shows them. Before a scene plays
// from its start, small over it all along, and after a film's credits.

import { el } from './dom.ts';

export const SITE = 'Jacklings.ai';

/** Who published the scene, as whoever shows it knows: a scene itself never says. */
export interface By { name: string }

/** The mark of Jacklings, a jackling's head, in its colours on dark: as the platform's icon.svg. */
const MARK = `<svg viewBox="4 3 56 56" aria-hidden="true"><rect fill="#2dd4bf" x="6" y="8" width="52" height="46" rx="14"/><rect fill="#0b4f49" x="4" y="28" width="56" height="6" rx="3"/>
<circle fill="#f0fdfa" cx="21.5" cy="31" r="9"/><circle fill="#f0fdfa" cx="42.5" cy="31" r="9"/><rect fill="#0b4f49" x="19.5" y="29" width="25" height="4" rx="2"/>
<circle fill="none" stroke="#0b4f49" stroke-width="5" cx="21.5" cy="31" r="9"/><circle fill="none" stroke="#0b4f49" stroke-width="5" cx="42.5" cy="31" r="9"/></svg>`;

function mark(): HTMLElement {
  const box = el('span', 'jacklings-mark');
  box.innerHTML = MARK;
  return box;
}

/** Any text may be a name: it is one line of plain text, cut where it is too long, and turns no text around it. */
const byLine = (before: string, { name }: By): HTMLElement => el('span', 'by', before, el('bdi', '', name));

/** Before a scene: as a film's maker presents it. */
export const presents = (): HTMLElement => el('div', 'presents', mark(), el('b', '', SITE), el('span', 'verb', 'presents'));

/** Then whose scene it is, in words like the opener's lines. */
export const whose = (by: By): HTMLElement => el('div', 'shown headline', byLine('A scene by ', by));

/** Over a scene as it plays. */
export function madeWith(): HTMLElement {
  const made = el('span', 'made-with', mark(), el('span', '', 'Made with Jacklings'));
  made.title = 'Made with Jacklings';
  return made;
}

/** After a film's credits: the last picture, which stays. */
export const farewell = (by?: By): HTMLElement => el('div', 'farewell', mark(), el('b', '', 'Made with Jacklings'), by && byLine('by ', by),
  el('span', '', 'Real AIs lived this. Nobody wrote it.'), el('span', 'site', `Watch more, or start your own: ${SITE}`));
