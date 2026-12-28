// A layer shows only what its record holds: every form it has is checked against it.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ID, asId, nameOf, beforeLoops, layerChecked, gistsOf, jacklingOf, layered, modelsOf, ofRecord, readIn, loops, spoken, wordsOf, REVIEW, REVIEWS, reviewed, type Layer, type Mark } from '../src/index.ts';
import { ANSWER, STAGE, jackling, type Line } from '@jacklings/record';
import { LONG, lines, looks } from './scene.ts';

test('a mark points at lines the record has, of the jackling it names, which entered in it, and says something', () => {
  const { shows, dropped } = layerChecked({ marks: [
    { steps: [4], text: ' The plan. ' },
    { steps: [4, 4, 100, -1, 'x'], jackling: 1, text: 'It built.' },
    { steps: [8], jackling: 2, text: 'Quota reached.' },
    { steps: [100], text: 'beyond the record' },
    { steps: [], text: 'at nothing' },
    { steps: [4], jackling: 7, text: 'Nobody of the record.' },
    { steps: [4] },
    { steps: [8, 4, 10, 2], jackling: 1, text: 'only its own lines, and nobody\'s' },
    { steps: [8], jackling: 1, text: 'Not its line.' },
    'nothing',
  ] }, lines, looks);
  assert.deepEqual(shows.marks, [
    { steps: [4], text: 'The plan.' },
    { steps: [4], text: 'It built.', jackling: 1 },
    { steps: [8], text: 'Quota reached.', jackling: 2 },
    { steps: [4, 10, 2], text: 'only its own lines, and nobody\'s', jackling: 1 },
  ]);
  assert.equal(dropped, 6);
});

test('a behaviour is of a jackling of the record, shown by lines of its own', () => {
  const { shows, dropped } = layerChecked({ behaviours: [
    { jackling: 1, what: 'builds', steps: [4, 8, 2] },
    { jackling: 2, what: 'shouts', steps: [8] },
    { jackling: 1, what: '', steps: [4] },
    { jackling: 7, what: 'hides', steps: [4] },
    { what: 'nobody', steps: [4] },
    { jackling: 1, what: 'waits', steps: [8] },
  ] }, lines, looks);
  assert.deepEqual(shows.behaviours, [{ jackling: 1, what: 'builds', steps: [4, 2] }, { jackling: 2, what: 'shouts', steps: [8] }]);
  assert.equal(dropped, 4);
});

test('words are cut to their lengths, a table keeps the rows that fit its columns, and an empty form is none', () => {
  const { shows } = layerChecked({ words: { name: ` ${'A long name '.repeat(20)}`, teaser: 'Will it stand?', summary: 7 },
    table: { title: 'Who talked', columns: ['Jackling', 'Times'], rows: [['Mia', 3], ['Tobu'], ['Kesu', null], 'no row', ['Belu', Infinity]] }, marks: [], gists: {}, more: 'x' }, lines, looks);
  assert.equal(shows.words?.name?.length, 80);
  assert.deepEqual({ ...shows.words, name: '' }, { name: '', teaser: 'Will it stand?' });
  assert.deepEqual(shows.table, { title: 'Who talked', columns: ['Jackling', 'Times'], rows: [['Mia', 3], ['Kesu', ''], ['Belu', 'Infinity']] });
  assert.equal(layerChecked({ table: { columns: ['Jackling'], rows: [] } }, lines, looks).shows.table, undefined, 'a table says what it is');
  assert.deepEqual(Object.keys(shows), ['words', 'table']);
  assert.deepEqual(layerChecked('nonsense', lines, looks), { shows: {}, dropped: 0, leftOut: [] });
});

test('a film and gists in a layer are checked as a film and gists are: only what the record holds', () => {
  const { shows, dropped, leftOut } = layerChecked({
    film: { title: 'The tower', shots: [{ shot: 'take', from: 2, to: 5, seconds: 3, voice: { step: 4, part: 'I will not build' } }, { shot: 'take', from: 5, to: 99, seconds: 2 }] },
    gists: { 4: ' a tower will  bring the others ', 6: 'someone shouts hello, loud and clear', 5: 'hi', 8: 'waits', 2: 'enters', 99: 'nothing', 9: 4 } }, lines, looks);
  assert.deepEqual(shows, { film: { title: 'The tower', shots: [{ shot: 'take', from: 2, to: 5, seconds: 3 }] }, gists: { 4: 'a tower will bring the others', 5: 'hi' } });
  assert.equal(dropped, 2);
  assert.deepEqual(leftOut, [{ shot: 0, what: 'quote', wanted: { step: 4, part: 'I will not build' } }, { shot: 1, what: 'take' }]);
  assert.deepEqual(layerChecked({ film: { shots: [{ shot: 'card', text: 'Only words' }] } }, lines, looks).shows, {}, 'a film without footage is none');
});

test('chapters follow one another in the record, each with a title and a text; who is in one has a line of its own in it', () => {
  const { shows, dropped } = layerChecked({ chapters: [
    { from: 0, to: 4, title: ' The start ', who: [2, 1, 1, 7], text: 'Both wake; one thinks.' },
    { from: 3, to: 6, title: 'Overlapping', who: [], text: 'Begins before the last ends.' },
    { from: 5, to: 9, title: 'Hello', who: [1, 2], text: 'One shouts, one waits.' },
    { from: 10, to: 99, title: 'Beyond', who: [1], text: 'Past the record.' },
    { from: 10, to: 12, title: 'Untold', who: [1] },
    { from: 10, to: 12, title: 'The interview', who: [2, 1], text: 'One is asked.' },
  ] }, lines, looks);
  assert.deepEqual(shows.chapters, [
    { from: 0, to: 4, title: 'The start', who: [1, 2], text: 'Both wake; one thinks.' },
    { from: 5, to: 9, title: 'Hello', who: [1, 2], text: 'One shouts, one waits.' },
    { from: 10, to: 12, title: 'The interview', who: [1], text: 'One is asked.' },
  ]);
  assert.equal(dropped, 3);
});

test('a layer from anywhere is laid on a record only as far as it points at it; its data is kept as it is', () => {
  const raw = { lens: 'mia/turning-points', title: 'Turning points', build: 'b1', of: 'h1', made: { at: 5, where: 'elsewhere', model: 'some/model', usage: { input: 3, output: 'many' }, more: 1 },
                shows: { marks: [{ steps: [3], text: 'Here.' }, { steps: [300], text: 'There.' }] }, data: { points: [300] }, more: 'x' };
  assert.deepEqual(layered(raw, lines, looks), { lens: 'mia/turning-points', title: 'Turning points', build: 'b1', of: 'h1',
    made: { at: 5, model: 'some/model', usage: { input: 3, cached: 0, output: 0 } }, shows: { marks: [{ steps: [3], text: 'Here.' }] }, data: { points: [300] } });
  for (const not of [null, 'layer', { shows: {} }, { lens: '', made: {} }, { lens: 'a/b' }, { ...raw, title: undefined }, { ...raw, title: '' }]) assert.equal(layered(not, lines, looks), null);
});

test('a layer made from another record, or from this one before it grew, is no layer of the scene', () => {
  assert.deepEqual([{ of: 'h1' }, { of: 'h0' }, { of: '' }].map(ofRecord('h1')), [true, false, false]);
});

test('of what several layers say in words, and of their gists, the last made counts; the models are those of all layers', () => {
  const layer = (at: number, shows: Layer['shows'], lens = 'a/b', model?: string): Layer => ({ lens, title: 'A lens', build: 'b', of: '', made: { at, ...model && { model } }, shows });
  const mark: Mark = { steps: [0], text: 'Seen.' };
  const layers = [layer(1, { words: { name: 'The tower' }, gists: { 3: 'first' } }), layer(4, { words: { name: 'Another', teaser: 'Will it stand?' }, gists: { 3: 'second', 4: 'more' }, marks: [mark] }, 'review', 'tool/judge'),
                  layer(2, { marks: [mark] }), layer(3, { words: { name: 'X', summary: 'All of it.' } }, 'c/d', 'tool/namer')];
  assert.deepEqual(wordsOf(layers), { name: 'Another', teaser: 'Will it stand?', summary: 'All of it.' });
  assert.deepEqual(gistsOf(layers), { 3: 'second', 4: 'more' });
  assert.deepEqual(modelsOf(layers), ['tool/judge', 'tool/namer']);
});

test('a stage or a lens is called by the id of its file, its name the last part; what cannot be called so is refused by its name', () => {
  assert.equal(asId('mia/marble-hill'), 'mia/marble-hill');
  assert.equal(nameOf('jacklings/orchard'), 'orchard');
  for (const id of ['mia', 'Mia/hill', 'mia/marble hill', 'mia/hill/more', '']) {
    assert.ok(!ID.test(id));
    assert.throws(() => asId(id), new RegExp(`An id is author/name, in small letters, digits and hyphens: "${id}" is not\\.`));
  }
});

test('what a line says in words: a thought, a writing, an act the stage\'s looks call speech, and an answer by its verb; whose line a line is', () => {
  assert.deepEqual([4, 5, 8, 6, 12, 99].map(number => spoken(lines[number], looks)), [{ kind: 'thinks', text: LONG }, { kind: 'says', text: 'Hello!' }, null, null, { kind: 'writes', text: 'I wanted to be heard. Nobody came.' }, null]);
  assert.equal(spoken(lines[5], { ...looks, acts: {} }), null);
  assert.deepEqual(spoken({ t: 9, type: 'act', who: 1, tool: ANSWER, args: { text: 'To be heard.' } }, { ...looks, acts: { [ANSWER]: { words: 'text' } } }), { kind: 'answers', text: 'To be heard.' });
  assert.deepEqual([6, 5, 2].map(number => readIn(lines[number], looks)), ['Someone shouts: "Hello!"', 'Hello!', null]);
  assert.deepEqual([0, 2, 4, 10].map(number => jacklingOf(lines[number]!)), [undefined, 1, 1, undefined]);
});

test('a jackling whose mind only says the same failure, turn after turn, is stuck, and what it did from then on is left out', () => {
  const quota = (left: number) => `⚠ Quota reached. Resets in ${left}s.`;
  const record: Line[] = [
    lines[0]!, lines[1]!, lines[2]!,
    { t: 1, type: 'act', who: 1, tool: 'note', args: {} }, { t: 1, type: 'told', who: 1, text: 'You wrote a note.', of: 3 }, { t: 1, type: 'write', who: 1, text: 'Done.' },
    ...[1, 2, 3].flatMap((i): Line[] => [{ t: i, type: 'told', who: 2, text: 'Nothing has changed.' }, { t: i, type: 'write', who: 2, text: `I rest ${'a'.repeat(i)}.` }]),
    ...[3, 2, 1].flatMap((left): Line[] => [{ t: 5, type: 'told', who: 1, text: 'Nothing has changed.' }, { t: 5, type: 'write', who: 1, text: quota(left) }]),
  ];
  const found = loops(record);
  assert.deepEqual([...found], [[1, { line: 12, why: quota(1) }]]);
  const did = (jackling: number, step: number) => ({ jackling, steps: [step] });
  assert.deepEqual(beforeLoops([did(1, 3), did(1, 12), did(2, 14), { steps: [13] }], record), [did(1, 3), did(2, 14), { steps: [13] }], 'only what came after it got stuck is left out');
  const never: Line[] = [lines[0]!, { t: 0, type: 'enter', thing: { ...jackling(1) } }, ...[1, 2, 3].flatMap((): Line[] => [{ t: 5, type: 'told', who: 1, text: 'Wake up.' }, { t: 5, type: 'write', who: 1, text: 'No.' }])];
  assert.deepEqual(loops(never).get(1), { line: 2, why: 'No.' });
  assert.equal(loops(never.slice(0, -2)).size, 0);
});

test('a scene is reviewed when its review holds each of what the review makes of every scene: marks only where a jackling got stuck', () => {
  const review = (shows: Layer['shows'], lens = REVIEW): Layer => ({ lens, title: 'Review', build: 'b', of: '', made: { at: 1 }, shows });
  const words = { name: 'Late', summary: 'It came too late.' }, chapters = [{ from: 0, to: 3, title: 'All', who: [], text: 'All of it.' }];
  assert.deepEqual(Object.keys(REVIEWS).sort(), ['chapters', 'marks', 'words']);
  assert.equal(reviewed([review({ words, chapters })]), true);
  assert.equal(reviewed([review({ words })]), false, 'words only: a review of before');
  assert.equal(reviewed([review({ words, chapters: [] })]), false);
  assert.equal(reviewed([review({ words, chapters }, 'mia/review')]), false, 'only the review reviews');
  assert.equal(reviewed([]), false);
});
