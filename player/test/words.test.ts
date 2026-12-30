// The words on the stage: how big they are, how long they stay, how far they scrolled, whose they are and where they go.

import './page.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANSWER, type Line } from '@jacklings/record';
import { NO_LOOKS, type Looks } from '@jacklings/looks';
import { jacklingLook, STAYS, type Member, type Timed } from '@jacklings/scene';
import { Playback } from '../src/playback.ts';
import { cloud, edgeTowards, outline, placed, type Box } from '../src/stage/placing.ts';
import { TYPE, lineWidth, opacityOf, saidAt, scrolled, staysFor, typeSize, unnamed, wordsIn } from '../src/words.ts';

const looks: Looks = { ...NO_LOOKS, acts: { say: { words: 'text' }, shout: { words: 'text', loudness: 'shout' }, hint: { words: 'word' }, [ANSWER]: { words: 'text' }, walk: {} } };
const LONG = 'The hints all fit the word and still one of them was made up. '.repeat(8).trim();
const act = (t: number, who: number, tool: string, args: Record<string, string> = {}): Line => ({ t, type: 'act', who, tool, args });
const record: Line[] = [
  { type: 'start', t: 0, stage: 'fire', settings: {}, cast: [], saving: 'medium', minutes: 5, phases: [{ kind: 'play' }], seed: 1, began: 0, things: [], blocks: [] },
  { type: 'enter', t: 0, thing: { what: 'jackling', id: 1, at: [0, 0, 0] } },
  { type: 'enter', t: 0, thing: { what: 'jackling', id: 2, at: [1, 0, 0] } },
  { type: 'think', t: 1, who: 1, text: 'I have no idea what the word is.' },
  act(2, 1, 'hint', { word: 'hoop' }),
  act(3, 2, ANSWER, { text: 'It was me.' }),
  act(4, 1, 'walk'),
  act(5, 2, 'shout', { text: LONG }),
];
const members = (...names: string[]): Member[] => names.map((name, at) => ({ number: at + 1, name, actor: at, role: 'one', model: '', look: jacklingLook(name) }));
const played = () => {
  const playback = new Playback();
  playback.jacklings = members('Snow', 'Odu');
  playback.add(record);
  playback.at(5);
  return playback;
};
const live = (step: number, now: number) => saidAt(played(), looks, step, t => now - t);
const take = (more: Partial<Timed>): Timed => ({ shot: 'take', from: 4, to: 6, seconds: 4, start: 0, end: 4, first: 2, last: 4, ...more } as Timed);

test('the shorter a text, the bigger its type, down to a smallest one; the longer, the wider', () => {
  assert.equal(typeSize('hoop'), TYPE.biggest);
  assert.ok(typeSize('hoop') > typeSize('I am voting for Aspen') && typeSize('I am voting for Aspen') > typeSize(LONG));
  assert.equal(typeSize(LONG), TYPE.smallest);
  assert.ok(lineWidth('hoop') < lineWidth(LONG));
});

test('words stay as long as they take to read, a few seconds at least', () => {
  assert.equal(staysFor('hoop'), STAYS.least);
  assert.ok(staysFor(LONG) > 30 && staysFor(LONG) < STAYS.most);
  assert.equal(staysFor('word '.repeat(2000)), STAYS.most);
  assert.deepEqual([0, 3, STAYS.least].map(since => opacityOf({ text: 'hoop', since })), [0, 1, 0]);
  assert.equal(opacityOf({ text: 'hoop', since: 100, quoted: true }), 1, 'a quote stays as long as its take');
});

test('a long text scrolls through once while it shows, and where it is follows from the time alone', () => {
  const at = (since: number) => scrolled(LONG, since, 0.4), whole = staysFor(LONG);
  assert.deepEqual([at(0), at(3), at(whole - 0.5), at(whole)], [0, 0, 1, 1]);
  assert.ok(Math.abs(at(whole / 2) - 0.5) < 0.02);
  const forward = [5, 10, 20, 30].map(at), back = [30, 20, 10, 5].map(at).reverse();
  assert.deepEqual(forward, back);
  assert.ok(forward.every((part, i) => !i || part >= forward[i - 1]!));
  assert.equal(scrolled('hoop', 3, 1), 0);
});

test('live, what each said aloud last shows, an answer as well, and no thought', () => {
  assert.deepEqual(live(6, 4).map(({ who, text, shape, since }) => [who, text, shape, since]), [[1, 'hoop', 'said', 2], [2, 'It was me.', 'said', 1]]);
  assert.deepEqual(live(3, 1), []);
  assert.deepEqual(live(7, 5).map(({ who, loudness }) => [who, loudness]), [[1, undefined], [2, 'shout']]);
  assert.deepEqual(live(7, 9).map(({ who }) => who), [2], 'the hint is over, the long text is still read');
});

test('a film\'s take shows its quote, as a thought where it is one, and what the others say in its lines; seconds are the film\'s', () => {
  const shown = (shot: Timed, step: number, since: number) => wordsIn(shot, played(), looks, step, since).map(({ who, text, shape, quoted, since }) => ({ who, text, shape, quoted: !!quoted, since }));
  assert.deepEqual(shown(take({ voice: { step: 3, part: 'no idea' } } as Partial<Timed>), 5, 3), [
    { who: 2, text: 'It was me.', shape: 'said', quoted: false, since: 1 }, { who: 1, text: 'no idea', shape: 'thought', quoted: true, since: 3 }]);
  assert.equal(shown(take({ voice: { step: 5 } } as Partial<Timed>), 5, 3).filter(({ who }) => who === 2).length, 1, 'whoever is quoted says nothing else');
  assert.deepEqual(shown(take({ from: 6, to: 6, first: 4, last: 4 }), 6, 3), [], 'what was said before the take is not in it');
  assert.deepEqual(shown(take({ end: 0.2, voice: { step: 5 } } as Partial<Timed>), 6, 0.1).map(({ quoted }) => quoted), [true], 'a time-lapse shows only its quote');
});

test('beside its name, what one says does not begin with that name again; the record keeps it', () => {
  assert.equal(unnamed('Snow: GG everyone, thanks for the game!', 'Snow'), 'GG everyone, thanks for the game!');
  assert.equal(unnamed('Snow here: tower is 4 now.', 'Snow'), 'tower is 4 now.');
  assert.equal(unnamed('The Interviewer: Who was it?', 'The Interviewer'), 'Who was it?');
  for (const whole of ['Tapir, thanks', 'Tapir: thanks', 'Snow, thanks', 'Snow here, at the hill.', "Snow's tower: done", 'snow: cold', 'Snow:', 'Snow', 'I am Snow: hello', 'Snowy: hello']) assert.equal(unnamed(whole, 'Snow'), whole);
  const lines = [...record.slice(0, 3), act(1, 1, 'say', { text: 'Snow: GG.' }), act(1, 2, 'say', { text: 'Snow: you won.' })], playback = new Playback();
  playback.jacklings = members('Snow', 'Odu');
  playback.add(lines);
  playback.at(2);
  assert.deepEqual(saidAt(playback, looks, 4, t => 2 - t).map(({ text }) => text), ['GG.', 'Snow: you won.']);
  assert.deepEqual(wordsIn(take({ from: 3, to: 4, voice: { step: 3 } } as Partial<Timed>), playback, looks, 4, 1).filter(({ quoted }) => quoted).map(({ text }) => text), ['GG.']);
  assert.deepEqual(lines[3], act(1, 1, 'say', { text: 'Snow: GG.' }));
});

const picture: Box = { left: 0, top: 0, right: 1000, bottom: 600 }, inside = ({ left, top, right, bottom }: Box) => left >= 0 && top >= 0 && right <= 1000 && bottom <= 600;
const meet = (one: Box, other: Box) => one.left < other.right && one.right > other.left && one.top < other.bottom && one.bottom > other.top;

test('a bubble is over its face where there is room, never on a face or on another bubble, and always in the picture', () => {
  const face = { x: 500, y: 400, r: 20 }, first = placed(200, 80, face, 14, picture, [face], [], []);
  assert.ok(first.box.bottom < 380 && first.box.left < 500 && first.box.right > 500);
  const other = { x: 560, y: 400, r: 20 }, second = placed(200, 80, other, 14, picture, [face, other], [first.box], []);
  assert.ok(!meet(first.box, second.box) && inside(second.box));
  const near = { x: 500, y: 120, r: 100 }, close = placed(300, 120, near, 14, picture, [near], [], []);
  assert.ok(inside(close.box) && !meet(close.box, { left: 420, top: 40, right: 580, bottom: 200 }), 'close to a face at the top it goes beside it');
});

test('a bubble keeps off what else is over the picture, and its tail off the other bubbles', () => {
  const face = { x: 500, y: 400, r: 20 }, banner: Box = { left: 300, top: 240, right: 700, bottom: 370 }, { box } = placed(200, 80, face, 22, picture, [face], [], [banner]);
  assert.ok(!meet(box, banner) && inside(box));
  const front: Box = { left: 450, top: 200, right: 550, bottom: 260 }, back = { x: 500, y: 330, r: 20 }, behind = placed(100, 60, back, 22, picture, [back], [front], []);
  assert.ok(behind.box.top > 330 || (behind.box.left + behind.box.right) / 2 !== 500, 'not straight above, through the other');
});

test('one out of the picture speaks from the edge towards it', () => {
  assert.deepEqual(edgeTowards(picture, { x: 2500, y: 300 }), { x: 1000, y: 300 });
  assert.deepEqual(edgeTowards(picture, { x: 500, y: -300 }), { x: 500, y: 0 });
});

test('a bubble has a tail to its jackling, a cloud small ones; with nobody to point to, neither', () => {
  assert.notEqual(outline(200, 80, { x: 100, y: 130 }), outline(200, 80));
  assert.equal(cloud(200, 80, { x: 100, y: 130 }).puffs.length, 3);
  assert.deepEqual(cloud(200, 80).puffs, []);
});
