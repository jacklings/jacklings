// The opener before a scene plays from its beginning: what this is, and its stage's own words.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { EMPTY_STAGE } from '@jacklings/scene';
import { LEAVES, motion, moved } from '../src/motion.ts';
import { LINE_SECONDS, OPENER_LINES, Opening, OPENS, PRESENTS_SECONDS, picturesOf } from '../src/opener.ts';

const ABOUT = 'What do AIs do when they wake up hungry on an island together? Share the apples, or set it all on fire? Find out at Orchard.';
const TEASER = 'Hungry AIs on an island. Who shares?';
const bundle = { stage: { ...EMPTY_STAGE, card: { title: 'Orchard', about: ABOUT, teaser: TEASER } } };
test('one thing at a time: Jacklings presents, what this is line by line, and the teaser of the scene\'s stage', () => {
  assert.deepEqual(picturesOf(bundle).map(one => one.shows === 'line' ? one.text : one.shows), ['presents', ...OPENER_LINES, TEASER]);
  assert.deepEqual(picturesOf({ stage: EMPTY_STAGE }).length, 1 + OPENER_LINES.length, 'a stage without a teaser');
});

test('each shows long enough to be read, and all of it is over soon', () => {
  const pictures = picturesOf(bundle), all = pictures.reduce((sum, one) => sum + one.seconds, 0);
  for (const one of pictures) if (one.shows === 'line') assert.equal(one.seconds, LINE_SECONDS.itself + LINE_SECONDS.word * one.text.split(' ').length + LEAVES);
  assert.ok(pictures.every(one => one.seconds >= 1.4) && all < 8.5, String(all));
});

test('who published the scene is named after Jacklings presents it, in a picture of its own with the time to read it, and only where a name is given', () => {
  const [presents, whose, ...lines] = picturesOf(bundle, { name: 'Mia' }), [first, ...same] = picturesOf(bundle);
  assert.deepEqual([presents, first], Array(2).fill({ shows: 'presents', seconds: PRESENTS_SECONDS }));
  assert.deepEqual(whose, { shows: 'whose', by: { name: 'Mia' }, seconds: LINE_SECONDS.itself + LINE_SECONDS.word * 4 + LEAVES });
  assert.deepEqual(lines, same);
});

test('words are there at once, grow slowly and stay sharp while they are read, and leave fast, blurred out', () => {
  const seconds = 2.25, at = (since: number) => motion(since, seconds), read = seconds - LEAVES;
  assert.deepEqual(at(0), { opacity: 0, scale: 1, blur: 0 });
  assert.equal(at(0.15).opacity, 1);
  assert.ok(at(0.3).scale < 1.005, 'hardly moving while the eye finds them');
  for (let since = 0.15; since < read; since += 0.1) {
    const now = at(since), next = at(Math.min(since + 0.1, read));
    assert.deepEqual([now.opacity, now.blur], [1, 0]);
    assert.ok(next.scale > now.scale && next.scale <= 1.0601);
  }
  const leaving = at(read + LEAVES / 2);
  assert.ok(leaving.opacity === 0.5 && leaving.blur > 1 && leaving.scale > 1.2);
  assert.equal(at(seconds).opacity, 0);
  assert.deepEqual(at(1), at(1), 'the same at the same second');
});

test('what stays does not leave, and with less motion words only come and go', () => {
  assert.deepEqual(motion(4, 4, { stays: true }), { opacity: 1, scale: 1.06, blur: 0 });
  for (const since of [0.2, 1, 2.1]) {
    const { scale, blur } = motion(since, 2.25, { still: true });
    assert.deepEqual([scale, blur], [1, 0]);
  }
  assert.equal(motion(2.25, 2.25, { still: true }).opacity, 0);
});

test('drawn, words follow what the viewer asked their system for', () => {
  const drawn = (reduced: boolean) => {
    Object.assign(globalThis, { matchMedia: () => ({ matches: reduced }) });
    const node = { style: {} } as HTMLElement;
    moved(node, 2.1, 2.25);
    return node.style;
  };
  assert.match(drawn(false).transform, /^scale\(1\.\d+\)$/);
  assert.match(drawn(false).filter, /^blur\(/);
  assert.deepEqual([drawn(true).transform, drawn(true).filter], ['', '']);
  assert.equal(drawn(true).opacity, drawn(false).opacity);
});

/** Plays the opener on to its next picture. */
const next = (opening: Opening): void => opening.tick(opening.showing()!.seconds);
const shows = (opening: Opening) => opening.showing()?.shows;

test('a scene played from its beginning opens: Jacklings presents, then its lines, then it plays', () => {
  const opening = new Opening();
  opening.put(true);
  assert.equal(opening.shows, false, 'it waits until the scene plays');
  opening.play(bundle);
  assert.deepEqual(opening.showing(), { shows: 'presents', seconds: PRESENTS_SECONDS, since: OPENS });
  opening.tick(0.5 - OPENS);
  opening.play(bundle);
  assert.equal(opening.showing()!.since, 0.5, 'paused and played on, it goes on where it was');
  for (const picture of picturesOf(bundle).slice(1)) {
    next(opening);
    const { since, ...showing } = opening.showing()!;
    assert.deepEqual(showing, picture);
    assert.ok(Math.abs(since - 0.5) < 1e-9, 'time that is over the one before is not lost');
  }
  next(opening);
  opening.play(bundle);
  assert.equal(opening.shows, false, 'once each time');
});

test('back at the beginning, it opens again', () => {
  const opening = new Opening();
  for (let time = 0; time < 2; time++) {
    opening.put(true);
    opening.play(bundle);
    assert.equal(shows(opening), 'presents');
    opening.skip();
    assert.equal(opening.shows, false);
  }
});

test('elsewhere it does not open, and an opener that shows gives way', () => {
  const opening = new Opening();
  opening.put(true);
  opening.play(bundle);
  opening.put(false);
  assert.equal(opening.shows, false);
  opening.play(bundle);
  assert.equal(opening.shows, false);
});
