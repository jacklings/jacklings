// Directing: a director's answer mended where it is only careless, what the check would change said back to it, the
// lines worth a gist, and a film said shot by shot as it plays.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { CAMERA_MOVES, READS, SHOTS, STAYS, VIEWS, directed, filmSaid, gistable, objections } from '../src/index.ts';
import { lines, looks } from './scene.ts';

const scene = { record: lines, looks };

test('a director\'s answer is mended where it is only careless: a take lasts as long as its words take to read, a still is short, each of its words on screen is read in turn, one take is the poster and one introduces each jackling', () => {
  const shots = [
    { shot: 'take', from: 2, to: 5, seconds: 0.5, on: 1, words: [{ role: 'narration', text: 'She waits now.' }, { role: 'headline', text: 'Still.' }], cover: true, intro: true },
    { shot: 'take', from: 8, to: 9, seconds: 6, on: 1, cover: true, intro: true },
    { shot: 'take', from: 40, to: 41, seconds: 2 },
  ];
  const { film, changes } = directed({ shots }, scene);
  assert.deepEqual(film.shots, [
    { shot: 'take', from: 2, to: 5, seconds: 3.3, on: 1, words: [{ role: 'narration', text: 'She waits now.' }, { role: 'headline', text: 'Still.' }], cover: true, intro: true },
    { shot: 'take', from: 8, to: 9, seconds: 4, on: 1 },
  ]);
  assert.deepEqual(changes, [{ shot: 0, what: 'seconds', wanted: 0.5, got: 3.3 }, { shot: 1, what: 'seconds', wanted: 6, got: 4 }, { shot: 2, what: 'take' }]);
  const said = objections(shots, changes, scene);
  assert.equal(said.length, 3);
  assert.match(said[0]!, new RegExp(`Shot 0: you gave it 0.5 seconds, it will play 3\\.3\\. A take lasts as long as its words take to read at ${READS} words a second`));
  assert.match(said[1]!, /^Shot 1: you gave it 6 seconds, it will play 4: a take cannot run slower than 1\/5 of the speed it happened at\./);
  assert.match(said[2]!, /^Shot 2 is left out/);
});

test('a take lasts no longer for a long line said aloud than its words stay on the picture', () => {
  const long = lines.map((line, number) => (number === 5 && line.type === 'act' ? { ...line, args: { text: 'word '.repeat(1000) } } : line));
  const { film } = directed({ shots: [{ shot: 'take', from: 2, to: 5, seconds: 2 }] }, { record: long, looks });
  assert.equal(film.shots[0]!.shot === 'take' && film.shots[0]!.seconds, STAYS.most);
});

test('a line long enough gets a gist; a film is said shot by shot as it plays, with the lines it shows; a director is told every view by the words the check knows', () => {
  assert.deepEqual([gistable(4, scene), gistable(5, scene)], [true, false]);
  const told = filmSaid({ title: 'Hello', story: 'One shouts.', shots: [{ shot: 'card', text: 'Morning', chapter: true }, { shot: 'take', from: 2, to: 5, seconds: 2, on: 1, words: [{ role: 'caption', text: 'Morning, by the well', at: 'centre', effect: 'type' }, { role: 'sequence', parts: ['She shouts.', 'Nobody hears.'] }] }] },
    scene, new Map([[5, '[5] 3s Mia SHOUTS "Hello!"']]));
  assert.match(told, /^The film "Hello" runs 0:0\d\. Its story, as its editor wrote it: One shouts\./);
  assert.match(told, /CARD \(chapter\): "Morning"/);
  assert.match(told, /TAKE lines \[2\]–\[5\], 2 s of the scene, 1\.0× fast · camera: on jackling 1\n {2}CAPTION \(type, centre\): "Morning, by the well"\n {2}SEQUENCE \(type\): "She shouts\."\n {2}SEQUENCE \(type\): "Nobody hears\."\n {2}It shows:\n {4}\[5\] 3s Mia SHOUTS "Hello!"/);
  for (const [view, means] of Object.entries({ ...VIEWS, ...CAMERA_MOVES })) assert.ok(SHOTS.includes(`"${view}" (${means})`));
  assert.match(filmSaid({ shots: [{ shot: 'take', from: 2, to: 5, seconds: 2, split: [{ on: 1, view: 'chase' }, { on: 2, with: 1 }, { at: [3, 2], move: 'crash' }] }] }, scene, new Map()),
    /camera: split in 3: on jackling 1, view chase \| on jackling 2, with 1 \| wide, at \(3,2\), move crash\n/);
});
