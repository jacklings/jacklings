// The opener before a scene plays from its beginning: what this is, and its stage's own words.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { EMPTY_STAGE } from '@jacklings/scene';
import { OPENER_LINE, Opening, PRESENTS_SECONDS, picturesOf } from '../src/opener.ts';

const ABOUT = 'What do AIs do when they wake up hungry on an island together? Share the apples, or set it all on fire? Find out at Orchard.';
const TEASER = 'Hungry AIs on an island. Who shares?';
const bundle = { stage: { ...EMPTY_STAGE, card: { title: 'Orchard', about: ABOUT, teaser: TEASER } } };
test('one thing at a time: Jacklings presents, what this is, and the teaser of the scene\'s stage', () => {
  assert.deepEqual(picturesOf(bundle).map(one => one.shows === 'line' ? one.text : one.shows), ['presents', OPENER_LINE, TEASER]);
  assert.deepEqual(picturesOf({ stage: EMPTY_STAGE }).length, 2, 'a stage without a teaser');
});

test('each shows long enough to be read, and all of it is over soon', () => {
  const pictures = picturesOf(bundle), all = pictures.reduce((sum, one) => sum + one.seconds, 0);
  assert.ok(pictures.every(one => one.seconds >= 1.5) && all < 7, String(all));
});

/** Plays the opener on to its next picture. */
const next = (opening: Opening): void => opening.tick(opening.showing()!.seconds);
const shows = (opening: Opening) => opening.showing()?.shows;

test('a scene played from its beginning opens: Jacklings presents, then its lines, then it plays', () => {
  const opening = new Opening();
  opening.put(true);
  assert.equal(opening.shows, false, 'it waits until the scene plays');
  opening.play(bundle);
  assert.deepEqual(opening.showing(), { shows: 'presents', seconds: PRESENTS_SECONDS, since: 0 });
  opening.tick(0.5);
  opening.play(bundle);
  assert.equal(opening.showing()!.since, 0.5, 'paused and played on, it goes on where it was');
  for (const picture of picturesOf(bundle).slice(1)) {
    next(opening);
    assert.deepEqual(opening.showing(), { ...picture, since: 0 });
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
