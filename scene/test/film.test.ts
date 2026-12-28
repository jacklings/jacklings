// Films: the check of a film against its record, its length, its poster and its credits.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { CREDITS, MOST_IN_FILM, READS, WORD_EFFECTS, WORD_ROLES, readingSeconds, wordsTimed, filmChapters, crewOf, filmLayers, filmOf, filmSeconds, filmed, introductions, named, posterTake, reel, teaser, sceneTitle, voiced, type Layer } from '../src/index.ts';
import { lines, looks } from './scene.ts';

const REVIEW = 'review', FILM = 'jacklings/film';

const take = { shot: 'take', from: 2, to: 5, seconds: 3 };
const shotsOf = (...shots: object[]) => filmed({ shots }, lines, looks).film.shots;

test('a film keeps only shots that are takes of its record, and only words that are in it; what it leaves out it names, and it mends nothing', () => {
  const { film, dropped, leftOut } = filmed({ title: ' Nobody came ', story: 'Mia calls. Nobody answers.', shots: [
    { shot: 'card', text: ' Nobody came ', sub: '' },
    { shot: 'take', from: 8, to: 10, seconds: 1, on: 1, close: true, voice: { step: 12, part: 'Nobody  came.' } },
    { shot: 'take', from: 2, to: 5, seconds: 0.2, on: 7, close: true },
    { shot: 'take', from: 4, to: 4, seconds: 3, voice: { step: 4, part: 'I will build.' } },
    { shot: 'take', from: 5, to: 5, seconds: 2, words: [{ role: 'narration', text: 'She waits.' }, { role: 'headline', text: 'Still.', effect: 'punch' }], voice: { step: 8 } },
    { shot: 'take', from: 8, to: 100, seconds: 2 },
    { shot: 'take', from: 11, to: 12, seconds: 2 },
    { shot: 'take', from: 9, to: 12, seconds: 2, voice: { step: 5 } },
    { shot: 'take', from: 5, to: 4, seconds: 2 },
    { shot: 'take', from: 4, to: 5 }, { shot: 'take', from: 4, to: 5, seconds: 0 }, { shot: 'take', from: 4, to: 5, seconds: 1e9 },
    { shot: 'card', text: ' ' }, { shot: 'explode', from: 2 }, 'nothing',
  ] }, lines, looks);
  assert.deepEqual(film, { title: 'Nobody came', story: 'Mia calls. Nobody answers.', shots: [
    { shot: 'card', text: 'Nobody came' },
    { shot: 'take', from: 8, to: 9, seconds: 1, on: 1, close: true, voice: { step: 12, part: 'Nobody came.' } },
    { shot: 'take', from: 2, to: 5, seconds: 0.2 },
    { shot: 'take', from: 4, to: 4, seconds: 3 },
    { shot: 'take', from: 5, to: 5, seconds: 2, words: [{ role: 'narration', text: 'She waits.' }, { role: 'headline', text: 'Still.', effect: 'punch' }] },
    { shot: 'take', from: 11, to: 12, seconds: 2 },
    { shot: 'take', from: 9, to: 9, seconds: 2, voice: { step: 5 } },
  ] });
  assert.deepEqual(leftOut.map(left => [left.shot, left.what]), [[2, 'camera'], [3, 'quote'], [4, 'quote'], [5, 'take'], [8, 'take'], [9, 'take'], [10, 'take'], [11, 'take'], [12, 'take'], [13, 'take'], [14, 'take']]);
  assert.deepEqual(leftOut[0], { shot: 2, what: 'camera', wanted: { on: 7, close: true } });
  assert.equal(dropped, 10);
  assert.deepEqual(filmed('nonsense', lines, looks), { film: { shots: [] }, dropped: 0, leftOut: [] });
  assert.deepEqual(shotsOf({ shot: 'card', text: 'Only words' }), [], 'a film needs footage');
  assert.deepEqual([voiced({ step: 5 }, lines, looks), voiced({ step: 12, part: 'Nobody came.' }, lines, looks)], ['Hello!', 'Nobody came.']);
});

test('a film runs as long as its shots: a take its seconds, a card as long as its words take to read, over the picture of the take after it', () => {
  const { shots, length } = reel({ shots: [{ shot: 'card', text: 'Nobody came' }, { shot: 'take', from: 8, to: 10, seconds: 1.7 }, { shot: 'take', from: 4, to: 4, seconds: 3 }, { shot: 'card', text: 'The end' }] }, lines);
  assert.deepEqual(shots.map(({ start, end, first, last }) => ({ start, end, first, last })), [
    { start: 0, end: 2.5, first: 9, last: 9 }, { start: 2.5, end: 4.2, first: 9, last: 30 }, { start: 4.2, end: 7.2, first: 2, last: 2 }, { start: 7.2, end: 9.7, first: 2, last: 2 }]);
  assert.equal(length, 9.7);
  assert.deepEqual(reel(undefined, lines), { shots: [], length: 0 });
});

test('the credits: each jackling once, with a moment that is a line of the record', () => {
  const { film } = filmed({ shots: [take], credits: [{ jackling: 1, role: ' the one who shared ', group: 'the builders', moment: 5 }, { jackling: 1, role: 'again' }, { jackling: 7 }, { jackling: 2, moment: 12 }, 'x'] }, lines, looks);
  assert.deepEqual(film.credits, [{ jackling: 1, role: 'the one who shared', group: 'the builders', moment: 5 }, { jackling: 2, moment: 12 }]);
});

test('the film\'s chapter cards are its storyline, its poster is the first take marked as cover or else the first, and a jackling is introduced where a take says so or else where one is first on it', () => {
  const shots = shotsOf({ shot: 'card', text: 'Nobody came' }, { shot: 'card', text: 'The call', sub: 'Mia wants to be heard.', chapter: true }, { ...take, on: 1 }, { ...take, on: 1, intro: true, cover: true }, { ...take, intro: true, cover: 'yes' },
    { ...take, on: 2 }, { shot: 'card', text: 'Silence', chapter: 'yes' });
  assert.deepEqual(filmChapters({ shots }), [{ title: 'The call', tells: 'Mia wants to be heard.' }]);
  assert.deepEqual(shots.slice(2, 5), [{ ...take, on: 1 }, { ...take, on: 1, cover: true, intro: true }, take]);
  assert.equal(posterTake(shots), shots[3]);
  assert.deepEqual(posterTake(shotsOf({ shot: 'card', text: 'Nobody came' }, { ...take, on: 2 }, take)), { ...take, on: 2 });
  assert.equal(posterTake([]), undefined);
  assert.deepEqual([...introductions(shots)], [[3, 1], [5, 2]]);
});

test('a take\'s camera: only what can be filmed', () => {
  assert.deepEqual(shotsOf(
    { ...take, on: 1, with: 1, view: 'shoulder', move: 'in' },
    { ...take, view: 'shoulder', at: [3, 2], close: true, move: 'up' },
    { ...take, on: 1, view: 'sky', whip: true },
    { shot: 'card', text: 'Later' }, { ...take, with: 1, at: [1, 'x'], view: 'top', whip: true },
    { ...take, on: 1, with: 2, view: 'flight', move: 'toString' },
  ), [
    { ...take, on: 1, view: 'shoulder', move: 'in' },
    { ...take, close: true, at: [3, 2] },
    { ...take, on: 1, whip: true },
    { shot: 'card', text: 'Later' }, { ...take, view: 'top' },
    { ...take, on: 1, with: 2, view: 'flight' },
  ]);
});

test('through its eyes and the chase are from a jackling itself, so they need one to be on; a crash zoom is a move like any', () => {
  assert.deepEqual(shotsOf(
    { ...take, on: 1, view: 'eyes', with: 2 }, { ...take, view: 'eyes' }, { ...take, on: 2, view: 'chase', move: 'crash' }, { ...take, view: 'chase', move: 'crash' },
  ), [{ ...take, on: 1, with: 2, view: 'eyes' }, { ...take }, { ...take, on: 2, view: 'chase', move: 'crash' }, { ...take, move: 'crash' }]);
});

test('a split take shows 2 to 4 cameras at once instead of its own: a part that cannot be filmed is left out, and with fewer than two it is a take as any', () => {
  const { film, leftOut } = filmed({ shots: [
    { ...take, split: [{ on: 1, view: 'chase' }, { on: 2, with: 1, close: true }, { at: [3, 2], move: 'crash' }] },
    { ...take, on: 1, view: 'low', whip: true, cover: true, intro: true, split: [{ on: 1 }, { on: 2 }] },
    { ...take, on: 2, split: [{ on: 1 }, { on: 7 }] },
    { ...take, split: [{ on: 1 }, {}, { on: 2 }, { at: [1, 1] }, { on: 1, view: 'eyes' }] },
    { ...take, split: 'both' },
  ] }, lines, looks);
  assert.deepEqual(film.shots, [
    { ...take, split: [{ on: 1, view: 'chase' }, { on: 2, with: 1, close: true }, { at: [3, 2], move: 'crash' }] },
    { ...take, split: [{ on: 1 }, { on: 2 }] },
    { ...take, on: 2 },
    { ...take, split: [{ on: 1 }, {}, { on: 2 }, { at: [1, 1] }] },
    { ...take },
  ]);
  assert.deepEqual(leftOut, [
    { shot: 1, what: 'camera', wanted: { on: 1, view: 'low', whip: true } },
    { shot: 2, what: 'camera', wanted: { split: [{ on: 1 }, { on: 7 }] } },
    { shot: 3, what: 'camera', wanted: { split: [{ on: 1 }, {}, { on: 2 }, { at: [1, 1] }, { on: 1, view: 'eyes' }] } },
    { shot: 4, what: 'camera', wanted: { split: 'both' } },
  ]);
  assert.deepEqual(reel({ shots: film.shots }, lines).length, 15, 'a split take lasts its seconds, as any');
});

test('a film is as long as its viewer sits through it: its shots and its credits, with the crew it names', () => {
  const layer = (lens: string, shows: Layer['shows']): Layer => ({ lens, title: 'A lens', build: 'b', of: '', made: { at: 0, model: 'claude/opus' }, shows });
  const layers = [layer(REVIEW, { words: { name: 'A scene' }, marks: [{ steps: [0], text: 'Here.' }] }), layer(FILM, { film: { shots: [{ shot: 'take', from: 0, to: 1, seconds: 10 }], crew: [{ what: 'Reviewed by', who: 'claude/opus' }] } })];
  const scene = (count: number) => ({ layers, jacklings: Array.from({ length: count }, () => ({ model: 'claude/opus' })), stage: { card: { title: 'Orchard' } } });
  assert.deepEqual(crewOf(scene(2)), [['Played by', 'claude/opus'], ['On the stage', 'Orchard'], ['Reviewed by', 'claude/opus'], ['Film cut by', 'claude/opus'], ['Recorded with', 'Jacklings']]);
  assert.equal(filmSeconds(scene(2)), 10 + CREDITS.opening + 2 * CREDITS.portrait + CREDITS.crew + CREDITS.maker);
  assert.equal(filmSeconds(scene(10)), 10 + CREDITS.opening + CREDITS.rollLine * (10 + crewOf(scene(10)).length) + CREDITS.maker);
  assert.equal(filmSeconds({ ...scene(2), layers: layers.slice(0, 1) }), 0);
});

test('of several films of a scene the first stands for it, unless another is chosen; a scene is called as its owner called it, else by its film, else by its layers', () => {
  const film = (lens: string, title: string, seconds: number, model?: string): Layer =>
    ({ lens, title: 'A film', build: 'b', of: '', made: { at: 0, ...model && { model } }, shows: { film: { title, shots: [{ shot: 'take', from: 0, to: 1, seconds }] } } });
  const words: Layer = { lens: REVIEW, title: 'Review', build: 'b', of: '', made: { at: 0 }, shows: { words: { name: 'A scene', teaser: 'Will it stand?' }, film: { shots: [] } } };
  const layers = [words, film(FILM, 'The cut', 10, 'claude/opus'), film('mia/film', 'Mine', 20)], [usual, mine] = filmLayers(layers);
  const scene = { layers, jacklings: [{ model: 'claude/opus' }], stage: { card: { title: 'Orchard' } } };
  assert.deepEqual([usual, mine], layers.slice(1));
  assert.equal(filmOf(layers), usual!.shows.film);
  assert.deepEqual([named({}, layers), named({}, layers, mine), named({}, [words]), named({ title: 'Mine' }, layers)], ['The cut', 'Mine', 'A scene', 'Mine']);
  assert.equal(named({}, []), 'No name yet');
  assert.equal(sceneTitle({}, []), undefined);
  assert.deepEqual([teaser({}, layers), teaser({ teaser: '' }, layers)], ['Will it stand?', '']);
  assert.deepEqual([crewOf(scene), crewOf(scene, mine)].map(crew => crew.find(([what]) => what === 'Film cut by')?.[1]), ['claude/opus', 'hand']);
  assert.deepEqual([filmSeconds(scene), filmSeconds(scene, mine)].map(seconds => seconds - CREDITS.opening - CREDITS.portrait - CREDITS.crew - CREDITS.maker), [10, 20]);
});

test('words on screen: each of a role there is, with its text or a sequence\'s parts, an effect and a caption\'s place it knows; what is not shown as asked is named', () => {
  const { film, leftOut } = filmed({ shots: [
    { ...take, words: [{ role: 'caption', text: ' Day two ', at: 'centre', effect: 'type' }, { role: 'sequence', parts: ['One.', 'Two.', ' '] }, { role: 'narration', text: 'x'.repeat(300) }] },
    { ...take, words: [{ role: 'whisper', text: 'Hm.' }, { role: 'narration', text: 'Calm.', at: 'centre', effect: 'wobble' }, { role: 'sequence', parts: ['Only one.'] }] },
    { ...take, words: [1, 2, 3, 4, 5].map(n => ({ role: 'headline', text: `${n}.` })) },
    { ...take, words: { role: 'headline', text: 'Alone.' } },
  ] }, lines, looks);
  assert.deepEqual(film.shots.map(shot => shot.shot === 'take' ? shot.words : []), [
    [{ role: 'caption', text: 'Day two', at: 'centre', effect: 'type' }, { role: 'sequence', parts: ['One.', 'Two.'] }, { role: 'narration', text: 'x'.repeat(MOST_IN_FILM.narration) }],
    [{ role: 'narration', text: 'Calm.' }],
    [1, 2, 3, 4].map(n => ({ role: 'headline', text: `${n}.` })),
    undefined,
  ]);
  assert.deepEqual(leftOut.map(left => [left.shot, left.what]), [[0, 'words'], [1, 'words'], [2, 'words'], [3, 'words']]);
  for (const [role, { effect }] of Object.entries(WORD_ROLES)) assert.ok(effect in WORD_EFFECTS, role);
});

test('a take\'s words show one after another, each as long as it takes to read, each part of a sequence too; the last stays to the end', () => {
  const timed = wordsTimed([{ role: 'caption', text: 'Day two' }, { role: 'sequence', parts: ['One apple.', 'Three apples.'], effect: 'punch' }], 12);
  assert.deepEqual(timed.map(({ text, effect, from, to }) => [text, effect, Math.round(from * 100) / 100, Math.round(to * 100) / 100]), [
    ['Day two', 'fade', 0, 4], ['One apple.', 'punch', 4, 8], ['Three apples.', 'punch', 8, 12]]);
  assert.equal(readingSeconds('One two three'), 1 + 3 / READS);
  assert.deepEqual(wordsTimed(undefined, 5), []);
});
