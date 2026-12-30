// The lens SDK: what an author's lens is given, and the helper that runs one without an AI.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { fitted } from '@jacklings/host';
import { recordHash, type Layer } from '@jacklings/scene';
import { NO_LOOKS, REFUSED, STAGE, beatsOf, inParts, jackling, lens, readThrough, recordTools, scriptLines, seamsOf, spineOf, type Line, type Looks } from '@jacklings/lens';
import { run, sceneOf } from '@jacklings/lens/test';
import turningPoints from '../examples/turning-points.ts';
import whoTalked from '../examples/who-talked.ts';

const say = (t: number, who: number, text: string): Line => ({ t, type: 'act', who, tool: 'say', args: { text } });
const lines: Line[] = [
  { type: 'start', t: 0, stage: 'meadow', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 600 }, { kind: 'epilogue', most: 60 }], seed: 1, began: 0, blocks: [], things: [] },
  { t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } },
  { t: 0, type: 'enter', thing: { ...jackling(1), status: 'alive' } }, { t: 0, type: 'enter', thing: { ...jackling(2), status: 'alive' } },
  say(2, 1, 'Anyone here?'), say(4, 2, 'Over here.'), say(6, 1, 'Coming.'),
  { t: 7, type: 'act', who: 1, tool: 'walk', args: { to: 'east' } }, { t: 7, type: 'told', who: 1, text: 'You walk east.', of: 7 },
  { t: 9, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'Time is up.' } },
];
const scene = sceneOf(lines, { jacklings: [{ number: 1, name: 'Mila', actor: 0, role: 'jackling', model: '', look: sceneOf(lines).jacklings[0]!.look }] });

test('a lens that needs no AI: who talked, by what each jackling is called', async () => {
  const { shows, asked, dropped } = await run(whoTalked, scene);
  assert.deepEqual(shows, { table: { title: 'Who talked', columns: ['Jackling', 'Times'], rows: [['Mila', 2], ['Jackling 2', 1]] } });
  assert.deepEqual([asked.length, dropped], [0, 0]);
});

test('a lens that asks an AI: its question holds the focus and the script, and marks that point outside the record are left out', async () => {
  const { made, shows, dropped, asked } = await run(turningPoints, scene, { focus: 'Only the big ones.', answers: [{ points: [{ step: 4, why: 'It answers.' }, { step: 40, why: 'Nothing is there.' }] }] });
  assert.deepEqual(made.marks, [{ steps: [4], text: 'It answers.' }, { steps: [40], text: 'Nothing is there.' }]);
  assert.deepEqual([shows.marks, dropped], [[{ steps: [4], text: 'It answers.' }], 1]);
  assert.deepEqual(asked[0]!.answer, { points: [{ step: 'number', why: 'text' }] });
  assert.match(asked[0]!.prompt, /^Find the turning points of this scene\. Only the big ones\.\n\n\[1\] 0s PLAY BEGINS\n\[2\] 0s Mila \(jackling 1\) WAKES\n/);
  assert.match(asked[0]!.prompt, /\[5\] 4s Jackling 2 \(jackling 2\) SAYS "Over here\."/);
});

test('a lens is given the scene to read: its record, the script and its lines by their numbers, and says how far it is; of other lenses only what it uses', async () => {
  const seen: unknown[] = [];
  const reading = lens({
    title: 'Reading', about: 'Reads.', makes: ['marks'],
    make({ scene, focus, progress, ...rest }) {
      progress(0.5, 'Reading');
      progress(1);
      seen.push(scene.record === lines, scene.script().split('\n').length, scene.scriptLines()[3], scene.called(1), focus, Object.keys(rest), 'layers' in scene, scene.uses);
      return {};
    },
  });
  assert.deepEqual([reading.title, reading.about], ['Reading', 'Reads.']);
  const { progress } = await run(reading, sceneOf(lines));
  assert.deepEqual(seen, [true, 9, { number: 4, text: '[4] 2s Jackling 1 (jackling 1) SAYS "Anyone here?"' }, 'Jackling 1', undefined, ['ask'], false, {}]);
  assert.deepEqual(progress, [[0.5, 'Reading'], [1]]);
});

test('a lens uses what other lenses made of the scene, of the kinds it says, the first made first; of what it gives it keeps only what it says it makes', async () => {
  const layer = (lens: string, at: number, shows: Layer['shows']): Layer => ({ lens, title: lens, build: 'b', of: recordHash(lines), made: { at, model: 'some/model' }, shows });
  const layers = [layer('mia/late', 2, { words: { name: 'Later' } }), layer('mia/first', 1, { words: { name: 'First' }, table: { title: 'Lines', columns: ['Line'], rows: [] } })];
  const naming = lens({ title: 'Naming', about: 'Names it again.', uses: ['words'], makes: ['words'], make: ({ scene }) => ({
    words: { name: (scene.uses.words ?? []).map(({ lens, made }) => `${made.name} of ${lens}`).join(', ') }, marks: [{ steps: [4], text: 'Not made here.' }] }) });
  const { made, shows } = await run(naming, sceneOf(lines, { layers }));
  assert.deepEqual(shows, { words: { name: 'First of mia/first, Later of mia/late' } });
  assert.equal(made.marks?.length, 1);
});

test('the script: one line for what each line of the record says to a reader, and none for what is only drawn', () => {
  const record: Line[] = [
    { type: 'start', t: 0, stage: 'meadow', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 600 }, { kind: 'epilogue', most: 60 }, { kind: 'interview', title: 'Questions', most: 180 }], seed: 1, began: 0, blocks: [], things: [{ ...jackling(3) }, { what: 'block', id: 'b1', kind: 'grass', at: [0, 0, 0] }] },
    { t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } },
    { t: 0, type: 'enter', thing: { ...jackling(1), status: 'alive' } }, { t: 0, type: 'told', who: 1, text: 'You wake on a meadow.\nYou are alone.', of: 2 },
    { t: 1, type: 'think', who: 1, text: 'Hm.' }, { t: 2, type: 'write', who: 1, text: 'A note to nobody.' },
    { t: 3, type: 'act', who: 1, tool: 'whisper', args: { text: 'Hello?' } }, { t: 3, type: 'told', who: 3, text: 'Someone whispers: "Hello?"', of: 6 }, { t: 3, type: 'told', who: 1, text: 'You whisper.', of: 6 },
    { t: 4, type: 'act', who: 1, tool: 'take', args: {} }, { t: 4, type: 'change', thing: { what: 'block', id: 'b1' }, now: { heldBy: 1, at: null }, of: 9 }, { t: 4, type: 'told', who: 1, text: 'You took it.', of: 9 },
    { t: 5, type: 'enter', thing: { what: 'vote', id: 'v1', open: true } }, { t: 5, type: 'enter', thing: { what: 'ballot', id: 'v1-1', vote: 'v1', by: 1, for: 3 } },
    { t: 6, type: 'change', thing: { what: 'vote', id: 'v1' }, now: { open: false, out: [3] } }, { t: 6, type: 'effect', what: 'announcement', text: 'Jackling 3 is out.' }, { t: 6, type: 'effect', what: 'spark', at: [0, 0, 1] },
    { t: 7, type: 'change', thing: jackling(1), now: { compacted: 1 } }, { t: 7, type: 'change', thing: jackling(1), now: { at: [1, 0, 0] } },
    { t: 8, type: 'change', thing: jackling(3), now: { status: 'dead', why: 'It was voted out.' } }, { t: 9, type: 'change', thing: jackling(3), now: { status: 'alive', why: null } },
    { t: 10, type: 'exit', thing: jackling(3) }, { t: 11, type: 'exit', thing: { what: 'vote', id: 'v1' } }, { t: 12, type: 'change', thing: STAGE, now: { round: 2 } },
    { t: 13, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'One is left.' } }, { t: 14, type: 'enter', thing: { ...jackling(3), status: 'alive' } }, { t: 15, type: 'act', who: 3, tool: 'shout', args: { text: 'Well played.' } },
    { t: 16, type: 'change', thing: STAGE, now: { phase: 'interview', why: 'Time is up.' } },
    { t: 18, type: 'told', who: 1, text: 'What did you want?', of: 27 }, { t: 18, type: 'act', who: 1, tool: 'answer', args: { text: 'To be heard.' } }, { t: 18, type: 'told', who: 1, text: 'Your answer is heard.', of: 29 },
    { t: 19, type: 'change', thing: STAGE, now: { ended: 'It is over.' } },
  ];
  const looks: Looks = { ...NO_LOOKS, blocks: { grass: { colour: '#5a8f3c' } }, acts: { say: { words: 'text' }, whisper: { words: 'text', loudness: 'whisper' }, shout: { words: 'text', loudness: 'shout' }, answer: { words: 'text' } }, effects: { announcement: { shows: [{ shows: 'announces' }] } } };
  const told = { ...sceneOf(record, { looks }), compacted: { 17: [1] } };
  assert.deepEqual(scriptLines(told).map(line => line.text), [
    '[1] 0s PLAY BEGINS',
    '[2] 0s Jackling 1 (jackling 1) WAKES', '[3] 0s Jackling 1 (jackling 1) NOTICES You wake on a meadow.', '[4] 1s Jackling 1 (jackling 1) THINKS Hm.', '[5] 2s Jackling 1 (jackling 1) WRITES (nobody reads it) A note to nobody.',
    '[6] 3s Jackling 1 (jackling 1) WHISPERS "Hello?"', '[7] 3s Jackling 3 (jackling 3) NOTICES Someone whispers: "Hello?"',
    '[9] 4s Jackling 1 (jackling 1) DOES take({}) at x 0, y 0', '[11] 4s Jackling 1 (jackling 1) IS ANSWERED You took it.',
    '[12] 5s vote v1 ENTERS {"open":true}', '[13] 5s ballot v1-1 ENTERS {"vote":"v1","by":1,"for":3}', '[14] 6s vote v1 CHANGES {"open":false,"out":[3]}', '[15] 6s THE GAME: Jackling 3 is out.',
    `[17] 7s Jackling 1 (jackling 1) REMEMBERS LESS: Its AI replaced the conversation so far by its own summary, to save tokens. Details from before may be gone.`,
    '[19] 8s Jackling 3 (jackling 3) IS GONE: It was voted out.', '[20] 9s Jackling 3 (jackling 3) WAKES again, remembering', '[21] 10s Jackling 3 (jackling 3) LEFT', '[22] 11s vote v1 EXITS', '[23] 12s the stage CHANGES {"round":2}',
    '[24] 13s EPILOGUE BEGINS: One is left.', '[25] 14s Jackling 3 (jackling 3) COMES BACK', '[26] 15s Jackling 3 (jackling 3) SHOUTS "Well played."', '[27] 16s QUESTIONS BEGINS: Time is up.',
    '[28] 18s Jackling 1 (jackling 1) NOTICES What did you want?', '[29] 18s Jackling 1 (jackling 1) ANSWERS: "To be heard."', '[31] 19s THE SCENE ENDS: It is over.',
  ]);
  assert.deepEqual(beatsOf(told).filter(beat => beat.happened === 'is answered').map(beat => [beat.number, beat.of]), [[8, 6], [11, 9], [30, 29]], 'what happened is there for a lens that writes its own lines');
});

test('the script says where on the stage: where one wakes, where what it acted on lies now or lay before, and the words a stage shows at a place', () => {
  const sign = { what: 'mark', id: 'm1' }, brick = { what: 'block', id: 'b1' };
  const record: Line[] = [
    { type: 'start', t: 0, stage: 'yard', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 600 }], seed: 1, began: 0, blocks: [], things: [{ what: 'block', kind: 'brick', at: [4, -2, 0] }] },
    { t: 0, type: 'enter', thing: { ...jackling(1), status: 'alive', at: [9, 0, 0] } }, { t: 0, type: 'enter', thing: { ...sign, text: 'Mia', at: [12, 0, 0] } },
    { t: 1, type: 'act', who: 1, tool: 'take', args: {} }, { t: 1, type: 'change', thing: { what: 'block', at: [4, -2, 0] }, now: { id: 'b1', at: null, heldBy: 1 }, of: 3 },
    { t: 2, type: 'act', who: 1, tool: 'walk', args: {} }, { t: 2, type: 'change', thing: jackling(1), now: { at: [8, 0, 0] }, of: 5 },
    { t: 3, type: 'act', who: 1, tool: 'put', args: {} }, { t: 3, type: 'change', thing: jackling(1), now: { at: [9, 1, 1] }, of: 7 }, { t: 3, type: 'change', thing: brick, now: { at: [9, 1, 0], heldBy: null }, of: 7 },
    { t: 4, type: 'change', thing: sign, now: { text: 'Mia · done' } }, { t: 5, type: 'change', thing: sign, now: { colour: '#ffffff' } },
  ];
  assert.deepEqual(scriptLines({ ...sceneOf(record, { looks: { ...NO_LOOKS, blocks: { brick: { colour: '#aa5533' } } } }), compacted: {} }).map(line => line.text.replace(' Jackling 1 (jackling 1)', '')), [
    '[1] 0s WAKES at x 9, y 0', '[2] 0s THE STAGE SHOWS "Mia" at x 12, y 0', '[3] 1s DOES take({}) at x 4, y -2', '[5] 2s DOES walk({})', '[7] 3s DOES put({}) at x 9, y 1', '[10] 4s THE STAGE SHOWS "Mia · done" at x 12, y 0',
  ]);
});

test('a lens has what the stage says of itself in one text, with what to watch for where it says that', async () => {
  const card = { title: 'Yard', about: 'A yard.', teaser: 'Who builds?' }, said: string[] = [];
  const reads = lens({ title: 'Reads', about: 'Reads.', makes: ['words'], make({ scene }) { said.push(scene.stageSaid()); return { words: { name: 'Read' } }; } });
  await run(reads, sceneOf([], { stage: { card: { ...card, watch: 'Watch who builds what.' }, rules: ['Bricks fall.'], ends: 'When all are done.', wins: 'The highest wins.' } }));
  await run(reads, sceneOf([], { stage: { card } }));
  assert.deepEqual(said, ['The stage: Yard. A yard.\nHow its world works: Bricks fall.\nHow a scene ends there: When all are done. The highest wins.\nWhat to watch for there: Watch who builds what.', 'The stage: Yard. A yard.']);
});

test('scripted answers: in the order asked or worked out from the question; one of the wrong shape, a missing one and an error are questions nobody answered', async () => {
  const twice = lens({ title: 'Twice', about: 'Asks twice.', makes: ['words'], async make({ ask }) {
    return { words: { name: await ask({ prompt: 'A name?', answer: 'text' }), summary: String(await ask({ prompt: 'How many?', answer: 'number' })) } };
  } });
  assert.deepEqual((await run(twice, scene, { answers: ['Two voices', 2] })).shows, { words: { name: 'Two voices', summary: '2' } });
  assert.deepEqual((await run(twice, scene, { answers: question => (question.answer === 'text' ? 'Named' : 7) })).shows, { words: { name: 'Named', summary: '7' } });
  await assert.rejects(run(twice, scene, { answers: ['Two voices', 'two'] }), /The answer scripted for question 2 is not of the shape "number"\./);
  await assert.rejects(run(twice, scene, { answers: ['Two voices'] }), /No answer is scripted for question 2: How many\?/);
  await assert.rejects(run(twice, scene, { answers: [new Error(REFUSED.late)] }), new Error(REFUSED.late));
});

test('a shape may leave a part to the lens to read: anything that is there', () => {
  const shape = { shots: ['anything'], 'title?': 'anything' } as const;
  assert.deepEqual([{ shots: [1, 'two', null, { three: 3 }] }, { shots: [], title: 4 }, { shots: 'none' }, {}].map(answer => fitted(shape, answer) !== undefined), [true, true, false, false]);
});

test('texts in parts: none longer than asked for when joined, unless one text alone is', () => {
  assert.deepEqual(inParts(['aa', 'bb', 'cc', 'dddddd', 'e'], 5), [['aa', 'bb'], ['cc'], ['dddddd'], ['e']]);
  assert.deepEqual(inParts(['aa', 'bb', 'cc'], 6, '--'), [['aa', 'bb'], ['cc']]);
  assert.deepEqual(inParts([], 5), []);
});

test('the spine of a scene: what carries its story, each by its line in the script\'s words, what a jackling did and was told between its lines as one note, and no hearing of what was said; its seams, where a phase begins and after a talk once each jackling there had a silent turn', () => {
  const walk = (t: number, who: number, to: string, at: number): Line[] => [{ t, type: 'act', who, tool: 'walk', args: { to } }, { t, type: 'told', who, text: `You walk ${to}.`, of: at }];
  const talked: Line[] = [
    ...lines.slice(0, 4), say(2, 1, 'Anyone here?'), { t: 2, type: 'told', who: 2, text: 'Mila says: "Anyone here?"', of: 4 }, say(4, 2, 'Over here.'),
    ...walk(5, 1, 'east', 7), ...walk(6, 1, 'east', 9), ...walk(7, 2, 'west', 11), { t: 8, type: 'write', who: 1, text: 'I went east.' }, say(9, 2, 'Bye.'),
    { t: 10, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'Time is up.' } },
  ];
  const told = sceneOf(talked, { jacklings: scene.jacklings });
  const spine = spineOf({ ...told, compacted: {} });
  assert.deepEqual(spine.map(line => line.text), [
    '[1] 0s PLAY BEGINS', '[2] 0s Mila (jackling 1) WAKES', '[3] 0s Jackling 2 (jackling 2) WAKES', '[4] 2s Mila (jackling 1) SAYS "Anyone here?"', '[6] 4s Jackling 2 (jackling 2) SAYS "Over here."',
    '[7–10] Mila: walk ×2', '[13] 8s Mila (jackling 1) WRITES (nobody reads it) I went east.', '[11–12] Jackling 2: walk {"to":"west"}', '[14] 9s Jackling 2 (jackling 2) SAYS "Bye."', '[15] 10s EPILOGUE BEGINS: Time is up.',
  ]);
  assert.deepEqual(spine.find(line => line.to !== undefined), { number: 7, to: 10, text: '[7–10] Mila: walk ×2' });
  assert.ok(!readThrough({ ...told, compacted: {} }).some(line => line.number === 5), 'hearing what another said is in the saying');
  assert.deepEqual(seamsOf({ ...told, compacted: {} }), [1, 13, 15], 'after the talk, both walked without a word: the next line of the spine may begin a stretch');
});

test('the record tools: the spine of a stretch, its lines by one filter (who, kinds, a kind of thing), a search, and counts on the same filter, of lines and of things on the stage', () => {
  const apple = (id: string): Line => ({ t: 3, type: 'enter', thing: { what: 'item', id, kind: 'apple', at: [1, 1, 0] } });
  const stocked: Line[] = [
    { ...lines[0] as Extract<Line, { type: 'start' }>, things: [{ what: 'creature', id: 'c1', kind: 'rabbit', at: [5, 5, 0] }] }, ...lines.slice(1, 4),
    say(2, 1, 'An apple!'), apple('i1'), apple('i2'),
    { t: 4, type: 'act', who: 2, tool: 'take', args: { what: 'i1' } }, { t: 4, type: 'told', who: 2, text: 'You take the apple.', of: 7 },
    { t: 4, type: 'exit', thing: { what: 'item', id: 'i1' }, of: 7 }, { t: 5, type: 'write', who: 1, text: 'The apple was taken.' }, say(6, 2, 'Mine now.'),
    { t: 9, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'Time is up.' } },
  ];
  const tools = recordTools({ ...sceneOf(stocked, { jacklings: scene.jacklings }), compacted: {} });
  const act = (name: string, args: object) => tools.act(name, args);
  assert.deepEqual(Object.keys(tools.tools), ['spine', 'lines', 'search', 'count']);
  assert.equal(act('count', { kinds: 'said' }), 'Lines: 2 (Mila (1) 1, Jackling 2 (2) 1).');
  assert.equal(act('count', { thing: 'apple' }), 'Lines: 6 (Mila (1) 2, Jackling 2 (2) 1, the stage 3).\napple: 0 there at the start, 2 entered, 1 left; most at once 2, first at [6]; 1 at the end.');
  assert.equal(act('count', { thing: 'rabbit' }), 'Lines: 0.\nrabbit: 1 there at the start, 0 entered, 0 left; most at once 1, first at [0]; 1 at the end.', 'a kind of thing is what a thing is, or its kind');
  assert.equal(act('count', { thing: 'jackling', to: 4 }), 'Lines: 2 (Mila (1) 1, Jackling 2 (2) 1).\njackling: 0 there at the start, 2 entered, 0 left; most at once 2, first at [3]; 2 at the end.');
  assert.equal(act('lines', { who: 'mila', kinds: 'said, writes' }), '[4] 2s Mila (jackling 1) SAYS "An apple!"\n[10] 5s Mila (jackling 1) WRITES (nobody reads it) The apple was taken.');
  assert.equal(act('search', { text: 'APPLE', who: '2' }), '[8] 4s Jackling 2 (jackling 2) IS ANSWERED You take the apple.');
  assert.equal(act('spine', { from: 4, to: 9 }), '[4] 2s Mila (jackling 1) SAYS "An apple!"\n[5] 3s item i1 ENTERS {"kind":"apple","at":[1,1,0]}\n[6] 3s item i2 ENTERS {"kind":"apple","at":[1,1,0]}\n[9] 4s item i1 EXITS\n[7–8] Jackling 2: take {"what":"i1"}');
  assert.deepEqual([act('count', { who: 'Bob' }), act('lines', { kinds: 'talks' }), act('lines', { from: 'x' }), act('search', {}), act('peek', {}), act('lines', { from: 99 })], [
    'There is no jackling "Bob": they are 1 Mila, 2 Jackling 2.', 'There is no kind "talks": the kinds are said, acts, answers, notices, writes, thinks, enters, kept, phases.',
    'From must be a whole number, 0 or more.', 'Text is missing.', 'There is no tool "peek".', 'No line passes that.',
  ], 'what it cannot do, it says in words');
});
