// The panel's page on the jacklings: side by side, in the order of the credits, and below
// the one picked: its card, what it knows and was told, and what it said when asked after the scene.

import { askedOf } from '@jacklings/record';
import { spoken } from '@jacklings/scene';
import { unnamed } from '../words.ts';
import { button, el } from '../dom.ts';
import { portrait } from '../stage/portrait.ts';
import { card } from './card.ts';
import type { InfoAsks, InfoShown, Used } from './shown.ts';

export function jacklingsPage(shown: InfoShown, usage: readonly Used[], picked: number | null, asks: InfoAsks & { pick(number: number): void }): HTMLElement {
  const { starring } = shown, one = starring.find(found => found.number === picked) ?? starring[0];
  if (!one) return el('div', 'jacklings', el('p', 'muted', 'Nobody has woken yet.'));
  const faces = starring.map(member => {
    const picture = portrait(member.look);
    const face = button(`face${member === one ? ' on' : ''}${member.gone ? ' gone' : ''}`, '', picture ? Object.assign(el('img'), { src: picture, alt: '' }) : null, el('b', '', member.name));
    face.style.setProperty('--who', member.look.colour);
    face.onclick = () => asks.pick(member.number);
    return face;
  });
  const { lines } = shown.playback;
  // What it was told on waking: every line it was told before it first acted, in the record's order.
  const ofIt = lines.filter(line => (line.type === 'told' || line.type === 'act') && line.who === one.number);
  const acted = ofIt.findIndex(line => line.type === 'act');
  const told = ofIt.slice(0, acted < 0 ? ofIt.length : acted).flatMap(line => (line.type === 'told' && shown.playback.sees(line) ? [line.text] : []));
  const answers = lines.flatMap((line, number) => {
    const said = line.type === 'act' && line.who === one.number && shown.playback.sees(line) ? spoken(line, shown.bundle.looks) : null;
    const asked = said?.kind === 'answers' ? askedOf(lines, number) : undefined;
    return said?.kind === 'answers' ? [...asked ? [el('p', 'muted', asked.line.text)] : [], el('p', 'words', unnamed(said.text, one.name))] : [];
  });
  return el('div', 'jacklings', el('div', 'faces', ...faces),
    one.note?.role ? el('p', 'role', one.note.role) : null,
    card(one, usage.filter(used => used.number === one.number), shown, asks),
    ...told.length ? [el('h3', '', 'Told on waking'), ...told.map(text => el('p', 'words', text))] : [],
    ...answers.length ? [el('h3', '', 'Asked after the scene'), ...answers] : []);
}
