// What a scene's layers and its names show, sorted for the page: and nothing of a layer's data.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { type Member, MOST_SOLO, CREDITS, type Film, type Layer } from '@jacklings/scene';
import { STAGE, jackling, placeKey, type Line, type ThingState } from '@jacklings/record';
import { billed, jacklingsIn, lastSeen, roleIconOf } from '../src/jacklings.ts';
import { asidesOf, filmLayers, filmTitle, marksIn, marksOn, modelsOf, tablesOf, ticksOf, withFilmFirst } from '../src/layers.ts';
import { namesShown } from '../src/names.ts';
import { chapterAt, partsOn, screenOf, screening, shotAt } from '../src/screening.ts';
import type { Present } from '../src/staged.ts';

const look = { hat: 'none', glasses: 'none', head: 'round', body: 'round', colour: '#e8553a' } as unknown as Member['look'];
const members: Member[] = [1, 2].map(number => ({ number, place: number, name: number === 1 ? 'Ada' : 'Bo', role: 'jackling', model: 'tool/model', look, told: '', knows: '', without: [] }) as unknown as Member);
const lines: Line[] = [
  { t: 0, type: 'start', stage: 'test', settings: {}, cast: [], saving: 'medium', minutes: 60, seed: 0, began: 0, blocks: [], things: [], phases: [{ kind: 'play', most: 60 }] },
  { t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } },
  { t: 1, type: 'enter', thing: { what: 'jackling', id: 1, status: 'alive', at: [0, 0, 0] } }, { t: 2, type: 'enter', thing: { what: 'jackling', id: 2, status: 'alive', at: [1, 0, 0] } },
  { t: 3, type: 'act', who: 1, tool: 'say', args: { text: 'Hello.' } },
  { t: 5, type: 'act', who: 2, tool: 'take', args: {} },
  { t: 8, type: 'change', thing: jackling(2), now: { status: 'dead', why: 'It fell.' } }, { t: 9, type: 'act', who: 1, tool: 'walk', args: {} },
  { t: 10, type: 'told', who: 1, text: 'Time is up.' },
];
const film: Film = { title: 'Two', credits: [{ jackling: 2, role: 'The taker', moment: 5, did: ['takes from others'] }], crew: [{ what: 'Reviewed by', who: 'tool/judge' }], shots: [
  { shot: 'card', text: 'One', sub: 'It begins', chapter: true }, { shot: 'take', from: 2, to: 4, seconds: 4, on: 1 },
  { shot: 'card', text: 'Later' }, { shot: 'take', from: 5, to: 7, seconds: 2, on: 2, words: [{ role: 'headline', text: 'Gone' }] },
] };
const layer = (lens: string, shows: Layer['shows'], model?: string, data?: unknown): Layer => ({ lens, title: `The lens ${lens}`, build: '1', of: 'hash', made: { at: 1, ...model && { model } }, shows, ...data !== undefined && { data } });
const layers: Layer[] = [
  layer('review', { words: { name: 'Two of them', summary: 'They met.' }, marks: [
    { steps: [4], jackling: 1, text: 'It offered.' }, { steps: [7], text: 'A turning point.' }, { steps: [6], jackling: 2, text: 'Got stuck.' },
  ] }, 'tool/judge', { private: 'not for the page' }),
  layer('acme/magic/counted', { behaviours: [{ jackling: 2, what: 'takes', steps: [5] }], marks: [{ steps: [5, 6], jackling: 2, text: 'The only one who takes.' }], table: { title: 'Who took', columns: ['Who', 'Took'], rows: [['2', 1]] } }),
  layer('jacklings/film', { film }, 'tool/cutter'),
  layer('jacklings/film', { film: { shots: [{ shot: 'take', from: 0, to: 8, seconds: 3 }] } }),
  layer('acme/empty', { film: { shots: [] } }),
];

test('every mark is drawn the same way: on the timeline where it first points, beside that line of the script, and on the card of the jackling it names', () => {
  const marks = marksIn(layers);
  assert.deepEqual(marksOn(marks, 2).map(mark => mark.text), ['Got stuck.', 'The only one who takes.']);
  assert.deepEqual(marksOn(marks, 3), []);
  assert.deepEqual(ticksOf(marks, lines, number => `J${number}`).map(tick => [tick.t, tick.text, tick.jackling]), [
    [3, 'J1: It offered.', 1], [5, 'J2: The only one who takes.', 2], [8, 'J2: Got stuck.', 2], [9, 'A turning point.', undefined],
  ]);
  const asides = asidesOf(marks, film);
  assert.deepEqual(asides.get(2), [{ kind: 'cue', text: 'CARD “One” · It begins' }, { kind: 'cue', text: 'SHOT 2: to [4] in 4s, on jackling 1' }]);
  assert.deepEqual(asides.get(4), [{ kind: 'mark', text: 'jackling 1: It offered.' }]);
  assert.deepEqual(asides.get(7), [{ kind: 'mark', text: 'A turning point.' }]);
  assert.deepEqual(asides.get(5)?.at(-1), { kind: 'mark', text: 'jackling 2: The only one who takes.' });
});

test('a scene\'s films are the layers that show shots; its tables and the AIs that made something of it come from its layers, and nothing names a lens or shows its data', () => {
  const films = filmLayers(layers);
  assert.deepEqual(films.map((one, at) => filmTitle(one, at)), ['Two · cut by tool/cutter', 'Film 2 · cut by hand']);
  assert.equal(withFilmFirst({ layers }, films[1]).layers[0], films[1]);
  assert.equal(withFilmFirst({ layers }, films[1]).layers.length, layers.length);
  assert.deepEqual(tablesOf(layers), [{ title: 'Who took', columns: ['Who', 'Took'], rows: [['2', 1]] }]);
  assert.deepEqual(modelsOf(layers), ['tool/judge', 'tool/cutter']);
  const shown = JSON.stringify([marksIn(layers), tablesOf(layers), ticksOf(marksIn(layers), lines, String), [...asidesOf(marksIn(layers), film)]]);
  assert.ok(!shown.includes('not for the page') && !shown.includes('The lens'));
});

test('a film is screened with its credits after it: a few jacklings one by one where each was last seen, as the film bills them, then who made it, and Jacklings', () => {
  const jacklings = jacklingsIn(lines, members), order = billed(jacklings, film.credits);
  assert.deepEqual(jacklings.map(one => [one.name, one.gone]), [['Ada', undefined], ['Bo', 'died']]);
  assert.deepEqual(order.map(one => [one.number, one.note?.role, one.note?.did]), [[2, 'The taker', ['takes from others']], [1, undefined, undefined]]);
  assert.equal(lastSeen(lines, 1), 7);
  assert.equal(lastSeen(lines, 2), 5);
  assert.ok(jacklings.length <= MOST_SOLO);
  const shown = screening(film, lines, order, { jacklings: members, stage: { card: { title: 'A stage' } }, layers });
  assert.deepEqual(shown.shots.map(shot => shot.shot === 'card' ? shot.text : `take ${shot.from}-${shot.to} on ${shot.on}`),
    ['One', 'take 2-4 on 1', 'Later', 'take 5-7 on 2', 'Starring', 'take 5-5 on 2', 'take 7-7 on 1', 'Made by', 'Made with Jacklings']);
  assert.deepEqual([...shown.credits].map(([at, credit]) => [at, credit.kind]), [[4, 'opening'], [5, 'portrait'], [6, 'portrait'], [7, 'crew'], [8, 'maker']]);
  const own = shown.shots[3]!.end;
  assert.equal(shown.length, own + CREDITS.opening + 2 * CREDITS.portrait + CREDITS.crew + CREDITS.maker);
  assert.deepEqual([...shown.introduced], [[1, 1], [3, 2]]);
  assert.equal(shown.angles.length, shown.shots.length);
  assert.notEqual(shown.angles[1], shown.angles[3], 'a cut is filmed from another side');
  const take = shown.shots[1]!;
  assert.deepEqual(shotAt(shown, (take.start + take.end) / 2), { index: 1, along: 0.5 });
  assert.equal(shotAt(shown, 1e9).index, 8);
  assert.equal(screenOf(shown, lines, 4), take.end);
  assert.equal(screenOf(shown, lines, 8), undefined, 'the film does not show that step');
  assert.equal(chapterAt(shown, take.start), 'One');
  assert.equal(chapterAt(shown, shown.length), 'Starring');
  assert.equal(screening(undefined, lines, order, { jacklings: members, stage: { card: { title: 'A stage' } }, layers }).shots.length, 0);
});

test('names are shown once each with the jacklings that use them; the names of the jackling followed come first', () => {
  const giver = (id: number, names: Record<string, string>, name?: string) => ({ id, names, ...name && { name } }) as Present;
  const home = placeKey([2, 3, 1]), them = [
    giver(1, { [home]: 'home', 'jackling 2': 'Boss' }, 'Me'),
    giver(2, { [home]: 'home', [placeKey([5, 5, 0])]: 'den', 'jackling 1': 'Captain' }),
    giver(3, { [home]: 'base', 'jackling 1': 'Captain' }),
  ];
  const things = new Map<string, ThingState>([1, 2, 3].map(id => [`jackling ${id}`, { what: 'jackling', id }]));
  const shown = namesShown(them, things);
  assert.deepEqual(shown.places, [{ at: [2, 3, 1], names: [{ text: 'home', by: [1, 2] }, { text: 'base', by: [3] }] }, { at: [5, 5, 0], names: [{ text: 'den', by: [2] }] }]);
  assert.deepEqual(shown.jacklings.get(1), { itself: 'Me', called: [{ text: 'Captain', by: [2, 3] }] });
  assert.deepEqual(shown.jacklings.get(2), { called: [{ text: 'Boss', by: [1] }] });
  assert.deepEqual(namesShown(them, things, 3).places[0]!.names, [{ text: 'base', by: [3] }, { text: 'home', by: [1, 2] }]);
  assert.deepEqual(namesShown(them, things, 3).jacklings.get(1)?.called, [{ text: 'Captain', by: [3, 2] }]);
  assert.deepEqual(namesShown([], new Map()), { places: [], jacklings: new Map() });
});

test('the legend shows the mask by the imposter, and nothing by an insider: their role names no icon', () => {
  const roles = { imposter: { title: 'Imposter', icon: 'venetian-mask' }, insider: { title: 'Insider' } };
  const [imposter, insider] = members.map((member, at) => ({ ...member, role: at === 0 ? 'imposter' : 'insider' }) as Member);
  assert.deepEqual(roleIconOf(imposter!, roles), { title: 'Imposter', icon: 'venetian-mask' });
  assert.equal(roleIconOf(insider!, roles), undefined);
});

test('the parts of a split take come on one after another, and the last by its half', () => {
  assert.deepEqual([0, 1.19, 1.3, 1.4, 2.9].map(since => partsOn(2, since, 3).map(on => Math.round(on * 10) / 10)), [[1, 0], [1, 0], [1, 0.5], [1, 1], [1, 1]]);
  /** When each part begins to come on. */
  const begins = (parts: number, lasts: number) => Array.from({ length: parts }, (_, at) => Array.from({ length: lasts * 100 }, (_, i) => i / 100).find(since => partsOn(parts, since, lasts)[at]! > 0));
  assert.deepEqual([begins(3, 2), begins(3, 4), begins(4, 1.5), begins(2, 20)], [[0, 0.41, 0.81], [0, 0.81, 1.61], [0, 0.26, 0.51, 0.76], [0, 1.21]], '0.4 to 1.2 seconds apart, closer only in a take too short for that');
});

test('seeking into a split take shows what is due by then, whatever was shown before', () => {
  const after = partsOn(3, 1, 3);
  partsOn(3, 2.9, 3);
  assert.deepEqual([after, partsOn(3, 1, 3), partsOn(3, 0, 3)], [[1, 1, 0], [1, 1, 0], [1, 0, 0]]);
});
