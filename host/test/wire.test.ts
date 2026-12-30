// Both ends of the wire, against each other: a stage and a lens behind it are what they are in front of it.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { checked, jackling } from '@jacklings/record';
import { guest } from '../src/guest.ts';
import { hostEnd, type Held } from '../src/hosted.ts';
import type { Module } from '../src/trait.ts';
import type { Making } from '../src/lens.ts';
import type { Host, StageDefinition } from '../src/stage.ts';
import type { Wire } from '../src/wire.ts';
import { engine } from './engine.ts';
import { BELFRY_TRAITS, belfry, broken, counted, field, plough, sow, turning } from './fixtures.ts';

function behind(exports: Record<string, unknown>, imported: Module[] = []): Held & { crossed: string[] } {
  const crossed: string[] = [], end = hostEnd();
  const tapped = (wire: Wire): Wire => message => {
    const reply = wire(message);
    crossed.push(message, reply);
    return reply;
  };
  const toGuest = guest(exports, imported, tapped(end.receive));
  return { ...end.open(tapped(toGuest)), crossed };
}

async function played(definition: StageDefinition) {
  const chosen = { bells: 2 }, { stage, lines, start, act, pass, reads, stirs, ends, waiting, phase, random } = engine(definition, chosen, 7, [{}, {}]);
  const seen: unknown[] = [definition.roles, definition.verbs(chosen), { scenery: stage.scenery() }];
  start();
  seen.push(stage.senses?.(1), stage.senses?.(2), stage.tools(1));

  seen.push(act(1, 'ring', { seconds: 5 }));
  pass(4);
  seen.push(waiting(), reads(1));
  pass(1);
  seen.push(waiting(), reads(1), reads(2));

  seen.push(act(1, 'ring', { seconds: 5 }), act(2, 'hush'), waiting());
  pass(10);
  seen.push(act(2, 'hush'));

  seen.push(act(1, 'peek'), act(2, 'peek'));
  pass(30);
  seen.push(stirs(1), reads(1));

  const knocked = act(1, 'knock');
  let answered = '';
  assert.ok(knocked instanceof Promise);
  void knocked.then(answer => { answered = answer; });
  seen.push(act(2, 'roll'));
  await new Promise(resolve => setImmediate(resolve));
  seen.push(answered, act(2, 'open'), await knocked);

  seen.push(act(1, 'roll'), act(2, 'roll'));
  ends('time', 'The time is up.');
  seen.push(phase());
  ends('hand', 'Ended by hand.');
  seen.push(phase());
  assert.throws(() => act(1, 'fly'), /The belfry has no fly\./);
  return { seen, lines, random: random() };
}

test('a stage behind the wire writes the record it writes in front of it: timers, causes, what is read later, tools that answer later, the seeded random', async () => {
  const { stage, crossed } = behind({ default: belfry });
  assert.ok(stage);
  const direct = await played(belfry), wired = await played(stage);
  assert.deepEqual(wired.seen, direct.seen);
  assert.deepEqual(wired.lines, direct.lines);
  assert.equal(wired.random, direct.random, 'after the same scene, the host has drawn as many numbers');
  checked(wired.lines);

  const [roles, verbs, { scenery: { things } }, senses] = direct.seen as [Record<string, { most: number }>, object, { scenery: { things: unknown } }, string];
  assert.equal(roles.ringer!.most, 4);
  assert.deepEqual(Object.keys(verbs), ['ring', 'hush', 'peek', 'knock', 'open', 'roll']);
  assert.deepEqual(things, [{ what: 'bell', id: 'bell', at: [5, 2, 0] }]);
  assert.equal(senses, 'You are number 1, by the bell at (5, 2).');
  assert.deepEqual(direct.seen.filter(one => typeof one === 'string' || Array.isArray(one)), [
    'You are number 1, by the bell at (5, 2).', 'You are number 2, by the bell at (5, 2).',
    'The bell will ring in 5 s.', [], ['The bell rings.'], ['The bell rings.'],
    'The bell will ring in 5 s.', 'You stop the bell.', 'The bell is still.',
    'They will be told.\nIt is second 15 of 300, 2027-01-15T08:00:15.000Z.', 'They will be told.\nIt is second 15 of 300, 2027-01-15T08:00:15.000Z.',
    'It is second 45 of 300, 2027-01-15T08:00:45.000Z.\nYou are number 1, by the bell at (5, 2).', [],
    'You roll 4.', '', 'You open the door.', 'Number 2 opens.',
    'You roll 6.', 'You roll 5.',
  ]);

  const said = direct.lines.map(line => (line.type === 'start' ? 'start' : [line.t, line.type, 'who' in line ? line.who : 'what' in line ? line.what : line.thing.id, 'text' in line ? line.text : 'tool' in line ? line.tool : '', line.of, line.secret].join(' ').trimEnd()));
  assert.deepEqual(said, [
    'start', '0 enter 1', '0 told 1 You wake up. 1', '0 enter 2', '0 told 2 You wake up. 3', '0 act 1 ring', '0 told 1 The bell will ring in 5 s. 5', '5 effect rings  5',
    '5 told 1 The bell rings. 7', '5 told 2 The bell rings. 7', '5 act 1 ring', '5 told 1 The bell will ring in 5 s. 10', '5 act 2 hush', '5 told 2 You stop the bell. 12',
    '15 act 2 hush', '15 told 2 The bell is still. 14', '15 act 1 peek', '15 told 1 It is second 15 of 300, 2027-01-15T08:00:15.000Z. 16', '15 told 1 They will be told. 16',
    '15 act 2 peek', '15 told 2 It is second 15 of 300, 2027-01-15T08:00:15.000Z. 16', '15 told 2 They will be told. 19', '45 told 1 It is second 45 of 300, 2027-01-15T08:00:45.000Z. 19',
    '45 told 1 You are number 1, by the bell at (5, 2).', '45 act 1 knock', '45 act 2 roll  true', '45 told 2 You roll 4. 25 true', '45 act 2 open',
    '45 told 2 You open the door. 27', '45 told 1 Number 2 opens. 24', '45 act 1 roll  true', '45 told 1 You roll 6. 30 true', '45 act 2 roll  true', '45 told 2 You roll 5. 32 true',
    '45 change stage', '45 effect announcement The epilogue begins. 34', '45 told 1 Now talk about it. 34', '45 told 2 Now talk about it. 34', '45 change stage', '45 act 1 fly',
  ]);
  assert.deepEqual([direct.lines[34], direct.lines[38]].map(line => line?.type === 'change' && line.now), [{ phase: 'epilogue', why: 'Time is up after 2 bells.' }, { ended: '1 of 2 bells rang.' }],
    'the stage gives its own reason when the time is up, and says how the scene came out');
  assert.deepEqual(direct.seen.filter(one => typeof one === 'number'), [1, 0, 0, 1, 2], 'the waiting timers, then the phase after each end');

  assert.ok(crossed.length > 100 && crossed.every(text => typeof text === 'string' && JSON.stringify(JSON.parse(text)) === text), 'only JSON crossed');
  assert.ok(!crossed.some(text => text.includes('function') || text.includes('=>')));
});

test('one build behind the wire runs many stages, each with its own host', () => {
  const { stage } = behind({ default: belfry });
  const first = engine(stage!, { bells: 1 }, 1), second = engine(stage!, { bells: 1 }, 2);
  assert.notDeepEqual(first.stage.scenery(), second.stage.scenery());
  for (const one of [first, second]) one.start();
  first.act(1, 'ring', { seconds: 1 });
  assert.deepEqual([first.waiting(), second.waiting()], [1, 0]);
  first.pass(1);
  assert.deepEqual([first.lines.length, second.lines.length], [7, 3]);
});

test('what is built is read from its own code: its stage as data or its lens, and the traits the stage has, each with its JackPack', () => {
  const { described, stage, lens } = behind({ default: belfry, helper: () => 1 }, [['@tom/farming', { field, sow }], ['@tom/tools', { plough }]]);
  assert.deepEqual(described.traits, BELFRY_TRAITS);
  const { looks: ____, verbs: _, phases: __, create: ___, traits: _____, ...data } = belfry;
  assert.deepEqual(described.stage, data);
  assert.deepEqual(Object.keys(stage!), [...Object.keys(data), 'looks', 'verbs', 'phases', 'create']);
  assert.equal(lens, undefined);
  const alone = behind({ default: turning });
  assert.deepEqual([alone.stage, alone.described.lens, typeof alone.lens?.make], [undefined, { title: 'Turning points', about: turning.about, makes: ['words', 'table'] }, 'function']);
});

const making = (more: Partial<Making> = {}): Making => ({
  scene: { about: { id: 'k7pm2xq9fte', state: 'done' as const, ended: { why: 'time', by: 'time' as const } }, jacklings: [], looks: belfry.looks({}),
           record: [{ t: 0, type: 'start', stage: 'belfry', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 300 }], seed: 7, began: 0, blocks: [], things: [] }, { t: 5, type: 'effect', what: 'rings' }, { t: 9, type: 'change', thing: { what: 'stage', id: 'stage' }, now: { ended: 'time' } }],
           stage: { card: { title: 'Belfry', about: 'A test.', teaser: 'Who wins?' }, rules: [], ends: '', settings: {}, roles: {} }, compacted: {}, uses: {} },
  ask: () => Promise.reject(new Error('Nobody to ask.')), progress() {}, ...more,
});

test('a lens behind the wire asks twice, each answer in its shape, says how far it is, and gives what it made', async () => {
  const { lens } = behind({ default: turning }), progress: unknown[] = [];
  const asking = (asked: unknown[] = []) => ({ asked, ask: (async (question: { prompt: string; answer: unknown }) => {
    asked.push(question);
    return asked.length === 1 ? { points: [{ line: 1, why: 'The bell rang.' }, { line: 2 }] } : 'Two bells';
  }) as Making['ask'] });
  const { ask, asked } = asking();
  const made = await lens!.make(making({ ask, focus: 'Be brief.', progress: (done, doing) => progress.push([done, doing]) }));
  assert.deepEqual(made, { words: { name: 'Two bells' }, table: { title: 'Turning points', columns: ['Line', 'Why'], rows: [[1, 'The bell rang.'], [2, '']] }, data: { asked: 2 } });
  assert.deepEqual(asked, [
    { prompt: 'Find the turning points of the 3 lines. Be brief.', answer: { points: [{ line: 'number', 'why?': 'text' }] } },
    { prompt: 'Name a scene with 2 turning points in Belfry.', answer: 'text' }]);
  assert.deepEqual(progress, [[0, 'reading'], [0.5, undefined]]);
  assert.deepEqual(await turning.make(making({ ask: asking().ask })), made, 'as in front of the wire');
});

test('a lens that needs no AI gives what it made; one whose question is refused, or that is not there, breaks with the reason', async () => {
  assert.deepEqual(await behind({ default: counted }).lens!.make(making()), { table: { title: 'Bells', columns: ['Rang'], rows: [[1]] } });
  await assert.rejects(Promise.resolve(behind({ default: broken }).lens!.make(making())), /Nobody to ask\./);
  const end = hostEnd(), held = end.open(guest({ default: turning }, [], end.receive));
  await assert.rejects(Promise.resolve({ ...held.lens!, make: held.lens!.make }.make(making())), /Nobody to ask\./);
});

test('a tool\'s later answer that comes before the asking is back is not lost', async () => {
  const end = hostEnd();
  const eager: Wire = message => {
    const { ask, args } = JSON.parse(message) as { ask: string; args: unknown[] };
    if (ask === 'describe') return JSON.stringify({ answer: { stage: { title: 'Eager' }, traits: [] } });
    if (ask === 'act') end.receive(JSON.stringify({ ask: 'acted', args: [args[1], { told: 'Done at once.' }] }));
    return JSON.stringify({ answer: ask === 'act' ? { later: true } : undefined });
  };
  const stage = end.open(eager).stage!.create({}, { jacklings: [] } as unknown as Host);
  assert.deepEqual(await stage.act(1, 'knock', {}, 5), { told: 'Done at once.' });
});

test('what a guest sends is checked at the border: a call with a wrong argument fails and says which, and the host is not asked', () => {
  const end = hostEnd(), asked: unknown[][] = [];
  const stage = end.open(guest({ default: belfry }, [], end.receive)).stage!;
  const heard = (name: string) => (...args: unknown[]) => { asked.push([name, ...args]); return (() => {}) as never; };
  stage.create({ bells: 1 }, { began: 0, minutes: 60, random: () => 0, now: () => 0, left: () => null, write: heard('write'), tell: heard('tell'), because: heard('because'), begin: heard('begin'), end: heard('end'), jacklings: [], copy: heard('copy'), after: heard('after'), quiet: heard('quiet'), mind: heard('mind') });
  const refused = (ask: string, ...args: unknown[]) => (JSON.parse(end.receive(JSON.stringify({ ask, args }))) as { error?: string }).error;
  const exit = { type: 'exit', thing: jackling(1) };
  assert.equal(refused('after', 1, 7, null), '"after" takes a number as argument 3, not null.', 'Infinity crosses as null');
  assert.equal(refused('after', 1, 7, '5'), '"after" takes a number as argument 3, not "5".');
  assert.equal(refused('write', 1, { ...exit, type: 'told' }), '"write" takes a line a stage writes (enter, change, exit, effect), without "t" and "of" as argument 2, not {"type":"told","thing":{"what":"jackling","id":1}}.');
  assert.match(refused('write', 1, { ...exit, of: 3 })!, /^"write" takes a line a stage writes/);
  assert.match(refused('write', 1, { ...exit, t: 0 })!, /^"write" takes a line a stage writes/);
  assert.match(refused('write', 1, [exit])!, /^"write" takes a line a stage writes/);
  assert.equal(refused('tell', 1, '1', 'Hello.'), '"tell" takes the number of a line or a jackling as argument 2, not "1".');
  assert.equal(refused('tell', 1, 1, { later: 'soon' }), '"tell" takes a text, or { later } for one worked out when it is read as argument 3, not {"later":"soon"}.');
  assert.equal(refused('tell', 1, 1, 'Hello.', { quiet: 1 }), '"tell" takes how it is told ({ about, quiet, secret }), or nothing as argument 4, not {"quiet":1}.');
  assert.equal(refused('tell', 1, 1, 'Hello.', { secret: false }), '"tell" takes how it is told ({ about, quiet, secret }), or nothing as argument 4, not {"secret":false}.');
  assert.equal(refused('because', 1, 1, -1), '"because" takes the number of a line or a jackling, or nothing as argument 3, not -1.');
  assert.equal(refused('copy', 1, 1.5), '"copy" takes the number of a line or a jackling as argument 2, not 1.5.');
  assert.equal(refused('mind', 1, 'guide', { knows: '', brief: '' }, { at: [0, 1] }), '"mind" takes where a host stands ({ at, turn }), or nothing as argument 4, not {"at":[0,1]}.');
  assert.equal(refused('end', 1), '"end" takes a text as argument 2, not nothing.');
  assert.equal(refused('ask', 1, 1, 'A name?', 'words'), '"ask" takes the shape of an answer as argument 4, not "words".');
  assert.equal(refused('made', 1), '"made" takes what a lens made as argument 2, not nothing.');
  assert.equal(refused('record', 1, 'rang', {}), 'Nothing here answers "record".');
  assert.equal(asked.length, 0, 'the host was not asked');
  assert.deepEqual([refused('after', 1, 7, 5), refused('write', 1, exit), refused('tell', 1, 1, 'Hello.', { about: 'time', secret: true }), refused('because', 1, 1), refused('because', 1, 2, 4), refused('closed', 1, 2), refused('mind', 1, 'guide', { knows: '', brief: '' }), refused('mind', 1, 'guide', { knows: '', brief: '' }, { at: [0, 1, 0], turn: 90 })],
    [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.deepEqual(asked.map(([name, first]) => [name, typeof first === 'function' ? 'what' : first]), [['after', 5], ['write', exit], ['tell', 1], ['because', undefined], ['because', 4], ['mind', 'guide'], ['mind', 'guide']]);
});

test('a timer a stage sets for what is no number of seconds fails where the stage set it', () => {
  const { start, act } = engine(behind({ default: belfry }).stage!);
  start();
  assert.throws(() => act(1, 'ring', { seconds: 'never' }), /"after" takes a number as argument 3, not null\./);
});

test('the places an error of the guest names are turned into its author\'s; what the guest writes is left as it is', () => {
  const end = hostEnd(text => text.replaceAll('belfry', 'stage.ts:3'));
  const { lines, start, act, reads } = engine(end.open(guest({ default: belfry }, [], end.receive)).stage!);
  start();
  assert.throws(() => act(1, 'fly'), /^Error: The stage\.ts:3 has no fly\.$/);
  end.receive(JSON.stringify({ ask: 'tell', args: [1, 1, 'You are in the belfry.'] }));
  assert.deepEqual([lines.at(-1), reads(1)], [{ t: 0, type: 'told', who: 1, text: 'You are in the belfry.' }, ['You are in the belfry.']]);
});

test('where a stage broke is told to the host, and nothing of the host to the stage', () => {
  const { stage, crossed } = behind({ default: belfry });
  const made = stage!.create({ bells: 1 }, { began: 0, random: () => 0, jacklings: [] } as unknown as Host);
  let thrown: Error | undefined;
  try { made.act(1, 'fly', {}, 1); } catch (error) { thrown = error as Error; }
  assert.match(thrown?.stack ?? '', /^Error: The belfry has no fly\.\n\s*at .*fixtures\.ts/);
  assert.ok(crossed.filter(text => text.includes('"stack"')).every(text => text.includes('The belfry has no fly.')));
});
