// The panel's page about a scene: its teaser and summary, its chapters, the AIs that made something of it, its film, the tables its layers show, and how it was set up.

import { chaptersOf, isLive, type About, type StageShown, filmChapters, teaser, wordsOf } from '@jacklings/scene';
import { USUAL_SAVING, startOf, type Actor, type Start } from '@jacklings/record';
import { button, clock, el, started, type Content } from '../dom.ts';
import { cutBy, focusesOf, modelsOf, tablesOf } from '../layers.ts';
import { usageText, type InfoAsks, type InfoShown, type Used } from './shown.ts';

export function aboutPage(shown: InfoShown, usage: readonly Used[], asks: InfoAsks): Content[] {
  const { bundle, film } = shown, scene = bundle.about, more = shown.more?.(scene) ?? {}, cut = film?.shows.film;
  const models = modelsOf(bundle.layers), used = bundle.layers.flatMap(layer => layer.made.usage ?? []);
  const focuses = focusesOf(bundle.layers).map(focus => ` (${focus})`).join('');
  const made = models.length ? `Made of it by ${models.join(', ')}${focuses}${used.length ? ` · ${usageText(used)} (estimated)` : ''}.` : 'No AI made anything of it yet: only what is counted is shown.';
  return [
    teaser(scene, bundle.layers) ? el('p', 'teaser', teaser(scene, bundle.layers)) : '',
    more.status ?? '',
    el('p', 'summary', wordsOf(bundle.layers).summary ?? (isLive(scene.state) ? 'This scene gets a name and a summary when it ends.' : scene.ended?.why ?? '')),
    ...chapters(shown, asks),
    usage.length ? el('p', 'muted note', `The jacklings: ${usageText(usage)}, as their AIs count them (estimated).`) : '',
    isLive(scene.state) ? '' : el('p', 'muted by', made, more.review ?? ''),
    ...(cut ? [
      el('h3', '', 'The film'),
      cut.story ? el('p', 'summary', cut.story) : '',
      filmChapters(cut).length ? el('ol', 'chapters', ...filmChapters(cut).map(chapter => el('li', '', el('b', '', chapter.title), chapter.tells ? ` ${chapter.tells}` : ''))) : '',
      el('p', 'muted by', `Cut ${cutBy(film)}. ${clock(shown.filmSeconds)} from ${clock(shown.playback.length)} of record.`),
    ] : []),
    ...tablesOf(bundle.layers).flatMap(table => [el('h3', '', table.title), el('div', 'table', el('table', '',
      el('thead', '', el('tr', '', ...table.columns.map(column => el('th', '', column)))),
      el('tbody', '', ...table.rows.map(row => el('tr', '', ...row.map(cell => el('td', typeof cell === 'number' ? 'number' : '', String(cell))))))))]),
    setup(startOf(bundle.record), bundle.stage),
    el('div', 'actions', ...(more.actions ?? [])),
  ];
}

/** What happened, chapter by chapter: each starts its moment when clicked. */
function chapters({ bundle }: InfoShown, asks: InfoAsks): Content[] {
  const all = chaptersOf(bundle.layers);
  if (!all.length) return [];
  return [el('h3', '', 'What happened'), el('ol', 'told-chapters', ...all.map(chapter => {
    const go = button('chapter', '', el('b', '', chapter.title), el('span', 'muted', clock(bundle.record[chapter.from]?.t ?? 0)));
    go.onclick = () => asks.moment(chapter.from, true);
    return el('li', '', go, el('p', '', chapter.text));
  }))];
}

function setup(start: Start, stage: StageShown): HTMLElement {
  const said = (value: unknown) => (value === true ? 'on' : value === false ? 'off' : value === '' ? '–' : Array.isArray(value) ? value.join(', ') || '–' : String(value));
  const fact = (title: string, value: unknown, usual?: unknown) =>
    el('div', `fact${usual !== undefined && JSON.stringify(usual) !== JSON.stringify(value) ? ' changed' : ''}`, el('span', '', title), el('b', '', said(value)));
  return el('details', 'setup', el('summary', '', 'How it was set up'),
    fact('Stage', stage.card.title),
    fact('Started', started(start.began)),
    fact('Token saving', start.saving, USUAL_SAVING),
    ...Object.entries(start.settings).map(([name, value]) => fact(stage.settings[name]?.title ?? name, value, stage.settings[name]?.usual)),
    ...[...new Set(start.cast.map(actor => actor.role))].flatMap(name => {
      const each = start.cast.filter(actor => actor.role === name);
      const once = (pick: (actor: Actor) => unknown, title: string) => {
        const values = each.map(pick), same = values.every(value => JSON.stringify(value) === JSON.stringify(values[0]));
        return same ? [fact(title, values[0])] : values.map((value, at) => fact(`${title} (${at + 1})`, value));
      };
      return [el('h4', '', stage.roles[name]?.title ?? name), fact('Jacklings', each.length), ...once(actor => actor.model, 'Model'), ...once(actor => actor.prompt, 'Prompt')];
    }));
}
