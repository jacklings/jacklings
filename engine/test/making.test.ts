// Running a lens on a finished scene: its questions go to an AI, what it made is checked against the record and comes back as a layer.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { recordHash, type Layer } from '@jacklings/scene';
import { REFUSED, saidWhole } from '@jacklings/host';
import { built } from '@jacklings/pack';
import { aisOf, asker, Doors, heldTime, loaded, made, sandboxReady, Scene, stageShown, type Answered, type Asker, type Loaded, type LensMaking } from '../src/index.ts';
import pond, { frogs } from './pond/stage.ts';

const LENS = `import type { LensDefinition } from '@jacklings/host';

const turning: LensDefinition = {
  title: 'Turning points', about: 'The moments after which the scene could not have gone back.', makes: ['words', 'marks'],
  async make({ scene, ask, focus = '', progress }) {
    progress(0, 'reading');
    const found = await ask({ prompt: \`Find the turning points of the \${scene.record.length} lines. \${focus}\`, answer: { points: [{ step: 'number', 'why?': 'text' }] } });
    progress(0.5);
    const name = await ask({ prompt: \`Name a scene with \${found.points.length} turning points in \${scene.stage.card.title}.\`, answer: 'text' });
    return { words: { name }, marks: found.points.map(point => ({ steps: [point.step], text: point.why ?? 'It turns here.' })), table: { title: 'Not made here', columns: [], rows: [] }, data: { asked: 2 } };
  },
};
const lenses: Record<string, LensDefinition> = {
  patient: {
    title: 'Patient', about: 'Asks three things at once and goes on without what is refused.', makes: ['table'],
    async make({ ask }) {
      const all = await Promise.allSettled(['one', 'two', 'three'].map(prompt => ask({ prompt, answer: { said: 'text' } })));
      return { table: { title: 'Asked', columns: ['Asked', 'Said'], rows: all.map((one, at) => [at + 1, one.status === 'fulfilled' ? one.value.said : \`refused: \${(one.reason as Error).message}\`]) } };
    },
  },
  endless: {
    title: 'Endless', about: 'Never comes back from its answer.', makes: ['words'],
    async make({ ask }) {
      try { await ask({ prompt: 'go', answer: 'text' }); for (;;) {} } catch { return {}; }
    },
  },
  counted: {
    title: 'Bells', about: 'Who had the bell rung.', makes: ['marks'],
    make: ({ scene }) => ({ marks: scene.record.flatMap((line, step) => {
      const rang = line.type === 'effect' && line.what === 'rings' && line.of !== undefined ? scene.record[line.of] : undefined;
      return rang?.type === 'act' ? [{ steps: [step], jackling: rang.who, text: 'Rings the bell.' }] : [];
    }) }),
  },
  given: {
    title: 'Given', about: 'Says what it was given of the scene, and what it uses.', uses: ['words'], makes: ['table'],
    make: making => ({ table: { title: 'Given', columns: ['Given'], rows: [
      ...[...Object.keys(making), ...Object.keys(making.scene).map(part => 'scene.' + part)].sort().map(part => [part]),
      ...Object.entries(making.scene.uses).flatMap(([kind, all]) => all.map(one => [\`\${kind} of \${one.lens}: \${JSON.stringify(one.made)}\`])),
    ] } }),
  },
  telling: {
    title: 'Telling', about: 'Keeps all it hears of a refusal, and passes it on.', makes: ['words'],
    async make({ ask }) {
      try {
        await ask({ prompt: 'go', answer: 'text' });
        return {};
      } catch (error) {
        const all = error as Error, heard = [all.message, all.stack, String(all.cause), JSON.stringify(all), Object.getOwnPropertyNames(all).join()].join('|');
        return { words: { name: all.message }, data: { heard } };
      }
    },
  },
  staged: {
    title: 'Staged', about: 'Asks with all it is given of the stage.', makes: ['words'],
    async make({ scene, ask }) {
      return { words: { name: await ask({ prompt: JSON.stringify(scene.stage), answer: 'text' }) } };
    },
  },
  reading: {
    title: 'Reading', about: 'Asks a question that reads the record.', makes: ['words'],
    async make({ ask }) {
      return { words: { name: await ask({ prompt: 'Read it.', answer: 'text', reads: true }) } };
    },
  },
  broken: {
    title: 'Broken', about: 'Breaks.', makes: ['words'],
    make({ scene }) {
      const nothing = scene.record[9999] as unknown as { text: string };
      return { words: { name: nothing.text } };
    },
  },
};
export default ONE;
`;
/** A lens's file holds one lens: each of these is built from a folder of its own. */
const lensFolder = (name: string): string => {
  const folder = mkdtempSync(join(tmpdir(), 'lens-'));
  writeFileSync(join(folder, 'lens.ts'), LENS.replace('export default ONE;', `export default ${name === 'turning' ? name : `lenses.${name}!`};`));
  return folder;
};

let turning: Loaded, others: Record<string, Loaded>, scene: LensMaking['scene'], rang: number;

before(async () => {
  await sandboxReady();
  turning = loaded(await built({ folder: lensFolder('turning'), id: 'test/turning' }));
  others = Object.fromEntries(await Promise.all(['patient', 'counted', 'given', 'staged', 'telling', 'reading', 'broken'].map(async name => [name, loaded(await built({ folder: lensFolder(name), id: `test/${name}` }))] as const)));
  const time = heldTime(), played = new Scene(pond, { time, seed: 3, params: frogs(1, { epilogue: false }), edition: { id: 'mia/pond', version: 1, build: 'p' } });
  played.start();
  await played.act(1, 'ring', { seconds: 2 });
  time.pass(2);
  played.end('Ended by hand.');
  rang = played.lines.findIndex(line => line.type === 'effect');
  scene = { about: { ...played.about(), state: 'done' }, jacklings: played.jacklings, record: played.lines, looks: pond.looks({}), stage: stageShown(pond), usage: played.usage, layers: [] };
});

const writing = (...answers: (string | Error)[]) => {
  const prompts: string[] = [];
  const ask: Asker = async (prompt, hears) => {
    const answer = answers[prompts.push(prompt) - 1] ?? 'nothing';
    hears.used({ input: 100, cached: 10, output: 20, cost: 0.5, paid: 'api' });
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { prompts, ask };
};
const making = (more: Partial<LensMaking> = {}): LensMaking => ({ scene, lens: turning.lens!, run: { lens: turning.edition.id, model: 'fake/big' }, title: 'Turning points', build: turning.edition.build, ...more });

test('a lens run with a focus that asks twice is answered by the AI, each answer in its shape, and gives a layer that points at the record', async () => {
  const { prompts, ask } = writing(`Here you are:\n{"points": [{"step": ${rang}, "why": "The bell rang."}, {"step": 9999}]}\nThat is all.`, ' Two bells \n');
  const progress: unknown[] = [];
  const { layer, dropped, usage, calls } = await made(making({ ask, run: { lens: turning.edition.id, model: 'fake/big', focus: 'Be brief.' }, progress: (done, doing) => progress.push([done, doing]) }));
  assert.deepEqual(prompts, [`Find the turning points of the ${scene.record.length} lines. Be brief.`, 'Name a scene with 2 turning points in Pond.']);
  assert.deepEqual(layer.shows, { words: { name: 'Two bells' }, marks: [{ steps: [rang], text: 'The bell rang.' }] }, 'of what it gives, only what it makes is kept');
  assert.equal(dropped, 1, 'a mark that points at no line is left out');
  assert.deepEqual([layer.lens, layer.build, layer.of, layer.data], ['test/turning', turning.edition.build, recordHash(scene.record), { asked: 2 }]);
  assert.deepEqual({ ...layer.made, at: 0 }, { at: 0, model: 'fake/big', focus: 'Be brief.', usage: { input: 200, cached: 20, output: 40 } }, 'it carries the run that made it');
  assert.deepEqual(usage, { input: 200, cached: 20, output: 40, cost: 1, paid: 'api' }, 'what it cost stays beside the layer');
  assert.deepEqual(calls.map(call => [call.seconds, call.stuck, call.kept]), [[0, undefined, undefined], [0, undefined, undefined]]);
  assert.deepEqual(progress, [[0, 'reading'], [0.5, undefined]]);
});

test('a lens that needs no AI runs without one', async () => {
  const counted = others.counted!;
  const { layer, calls } = await made(making({ lens: counted.lens!, run: { lens: counted.edition.id, model: 'fake/big' }, build: counted.edition.build }));
  assert.deepEqual(layer.shows, { marks: [{ steps: [rang], jackling: 1, text: 'Rings the bell.' }] });
  assert.deepEqual([layer.lens, layer.made.model, layer.made.usage, calls], ['test/counted', 'fake/big', undefined, []]);
  await assert.rejects(made(making()), /^Error: There is no AI to ask\.$/);
});

test('a lens is given of the scene what it may read and, of the kinds it uses, what other lenses made of this record: not its cover, what it cost or the layers themselves', async () => {
  const layer = (lens: string, of: string): Layer => ({ lens, title: lens, build: 'b', of, made: { at: 1 }, shows: { words: { summary: 'Frogs.' }, marks: [{ steps: [rang], text: 'A bell.' }] } });
  const whole = { ...scene, format: 6, layers: [layer('test/review', recordHash(scene.record)), layer('test/old', 'x'), layer('test/given', recordHash(scene.record))], cover: 'data:image/jpeg;base64,/9j/2Q==', usage: { 1: { input: 1, cached: 0, output: 1 } } };
  const { layer: given } = await made(making({ scene: whole, lens: others.given!.lens!, run: { lens: 'test/given', model: 'fake/big' } }));
  assert.deepEqual(given.shows.table!.rows, [['ask'], ['progress'], ['scene'], ['scene.about'], ['scene.compacted'], ['scene.jacklings'], ['scene.looks'], ['scene.record'], ['scene.stage'], ['scene.uses'], ['words of test/review: {"summary":"Frogs."}']]);
});

test('what a scene tells of its stage, and so what a lens can ask an AI with, has its about and never its points', async () => {
  const points = ['Frogs in a row.', 'They hop and croak.', 'A bell rings.'];
  const { prompts, ask } = writing('Frogs');
  await made(making({ scene: { ...scene, stage: stageShown({ ...pond, points }) }, lens: others.staged!.lens!, run: { lens: 'test/staged', model: 'fake/big' }, ask }));
  assert.ok(prompts[0]!.includes(JSON.stringify(pond.about)));
  for (const point of points) assert.ok(!prompts[0]!.includes(point), point);
});

test('an answer whose part that may be missing is null is taken without it, not asked for again', async () => {
  const { prompts, ask } = writing(`{"points": [{"step": ${rang}, "why": null}]}`, 'A name');
  const { layer } = await made(making({ ask }));
  assert.deepEqual([layer.shows.marks, prompts.length], [[{ steps: [rang], text: 'It turns here.' }], 2]);
});

test('an answer that is broken or not of its shape is asked for once more, and so is one the AI fell silent on; twice, the question is refused', async () => {
  const mended = writing('I cannot.', '{"points": []}', new Error(REFUSED.late), 'A name');
  const { layer, calls } = await made(making({ ask: mended.ask }));
  assert.deepEqual([layer.shows.words, mended.prompts.length], [{ name: 'A name' }, 4]);
  assert.deepEqual(calls.map(call => call.stuck), [undefined, true], 'one entry for each question, in the order they were asked');
  await assert.rejects(made(making({ ask: writing('{"points": 3}', '{"points": [{"step": "one"}]}').ask })), /^Error: The AI did not answer as asked\.$/);
  await assert.rejects(made(making({ ask: writing(new Error(REFUSED.late), new Error(REFUSED.late)).ask })), /^Error: The AI did not answer in time\.$/);
  await assert.rejects(made(making({ ask: writing(new Error('Not logged in.')).ask })), /^Error: The AI failed to answer\.$/);
});

test('questions asked at once are answered at once, and a lens goes on without the one that is refused', async () => {
  const waiting: (() => void)[] = [];
  const ask: Asker = async prompt => {
    await new Promise<void>(resolve => waiting.push(resolve));
    if (prompt === 'two') throw new Error(REFUSED.late);
    return `{"said": "${prompt}!"}`;
  };
  const making3 = made(making({ lens: others.patient!.lens!, run: { lens: 'test/patient', model: 'fake/big' }, ask }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(waiting.length, 3, 'all three are with the AI');
  for (let round = 0; round < 2; round++) {
    for (const answer of waiting.splice(0)) answer();
    await new Promise(resolve => setImmediate(resolve));
  }
  const { layer, calls } = await making3;
  assert.deepEqual(layer.shows.table!.rows, [[1, 'one!'], [2, 'refused: The AI did not answer in time.'], [3, 'three!']]);
  assert.deepEqual(calls.map(call => call.stuck), [undefined, true, undefined]);
});

test('an AI that fails tells the lens why in our words only: what its program said stays here, as the cause', async () => {
  const raw = 'Error: spawn /home/someone/.local/bin/claude ENOENT (key not-a-real-key)\n';
  const failing = aisOf({ fake: { title: 'Fake', about: '', site: '', noOwnTools: { how: '', shown: '' }, setup: async () => ({ there: true }), providers: async () => [],
    wake(waking) {
      setImmediate(() => { waking.failed(raw); waking.stopped(); });
      return { tell: () => {}, end: () => {} };
    } } }, { programs: { install: () => assert.fail('installed') } });
  const ask = asker(failing, 'fake/big');
  const { layer } = await made(making({ lens: others.telling!.lens!, run: { lens: 'test/telling', model: 'fake/big' }, ask }));
  assert.equal(layer.shows.words!.name, REFUSED.failed);
  assert.doesNotMatch(JSON.stringify(layer), /someone|not-a-real-key|ENOENT/, 'nothing of it reaches the layer');
  const rethrown = await made(making({ ask })).catch((error: unknown) => error);
  assert.equal((rethrown as Error).message, REFUSED.failed);
  assert.ok(saidWhole(rethrown).includes(raw.trim()), 'what broke stays here, for the log');
});

test('a making that is cut off is taken up again with the answers it had: nothing is asked twice', async () => {
  const cutting = new AbortController(), kept: Answered[] = [];
  const first = writing('{"points": []}');
  const hanging: Asker = (prompt, hears) => (first.prompts.length ? new Promise(() => cutting.abort()) : first.ask(prompt, hears));
  await assert.rejects(made(making({ ask: hanging, answered: one => kept.push(one), signal: cutting.signal })), /^Error: Cut off\.$/);
  assert.equal(kept.length, 1);
  const again = writing('Later');
  const { layer, calls } = await made(making({ ask: again.ask, kept }));
  assert.deepEqual([again.prompts, layer.shows.words], [['Name a scene with 0 turning points in Pond.'], { name: 'Later' }]);
  assert.deepEqual(calls.map(call => call.kept), [true, undefined]);
});

test('a lens that breaks ends its making with the reason, and where in its author\'s file', async () => {
  await assert.rejects(made(making({ lens: others.broken!.lens!, run: { lens: 'test/broken', model: 'fake/big' } })), /^Error: The lens broke: cannot read property 'text' of undefined \(lens\.ts:\d+\)$/);
});

test('a lens that is stopped while it waits for the AI, or that never comes back from the answer, ends the making with the reason', async () => {
  const limits = { megabytes: 64, seconds: 0.2 }, rules = await built({ folder: lensFolder('turning'), id: 'test/turning', limits });
  const closed = loaded(rules, limits);
  const waiting = made(making({ lens: closed.lens!, ask: () => new Promise(resolve => setTimeout(() => resolve('{"points": []}'), 20)) }));
  closed.close();
  await assert.rejects(waiting, /^Error: The lens broke: It was closed\.$/);
  const endless = loaded(await built({ folder: lensFolder('endless'), id: 'test/endless', limits }), limits);
  await assert.rejects(made(making({ lens: endless.lens!, run: { lens: 'test/endless', model: 'fake/big' }, ask: writing('go on').ask })), /^Error: The lens broke: Its code did not come back within 0\.2 s: it was stopped\.$/);
  await assert.rejects(made(making({ lens: endless.lens!, run: { lens: 'test/endless', model: 'fake/big' }, ask: writing('go on').ask })), /it was stopped\./, 'it is stopped for good');
});

test('a question that reads the record is asked with the record tools the runner serves, apart from the same question asked once; where none are served, it is refused', async () => {
  const reading = others.reading!, heard: (string | undefined)[] = [];
  const ask: Asker = async (_, hears) => (heard.push(hears.tools), 'Read');
  const { layer } = await made(making({ lens: reading.lens!, ask, tools: 'http://127.0.0.1:1/mcp/key/0' }));
  assert.deepEqual([layer.shows.words, heard], [{ name: 'Read' }, ['http://127.0.0.1:1/mcp/key/0']]);
  await assert.rejects(made(making({ lens: reading.lens!, ask })), { message: REFUSED.unread });
});

test('the doors lend any tools at an address of their own until closed, as MCP over HTTP', async () => {
  const doors = new Doors();
  await doors.open();
  const lent = doors.lend({ tools: () => ({ count: { about: 'Counts.', args: { of: { type: 'text', about: 'What.' } } } }), act: async (who, tool, args) => `${who} ${tool} ${JSON.stringify(args)}` });
  const rpc = (method: string, params = {}) => fetch(lent.at(0), { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const result = async (method: string, params = {}) => ((await (await rpc(method, params)).json()) as { result: any }).result;
  assert.deepEqual((await result('tools/list')).tools, [{ name: 'count', description: 'Counts.', inputSchema: { type: 'object', properties: { of: { type: 'string', description: 'What.' } }, required: ['of'] } }]);
  assert.equal((await result('tools/call', { name: 'count', arguments: { of: 'apples' } })).content[0].text, '0 count {"of":"apples"}');
  lent.close();
  assert.equal((await rpc('tools/list')).status, 404);
  doors.close();
});
