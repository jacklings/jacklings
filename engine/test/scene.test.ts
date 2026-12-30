// A running scene: seats, tools, waiting, what a jackling is told, rests, dying and coming back, leaving, its phases, and the record of it all.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mind, Params, Run, StageDefinition } from '@jacklings/host';
import { STAGE, answerOf, checked, isDead, jackling, thingOf, toldOf, viewedAfter, type Line } from '@jacklings/record';
import { heldTime, Scene, type SceneOptions } from '../src/index.ts';
import { timeSaid } from '@jacklings/stage';
import pond from './pond/stage.ts';
import { NAMES } from '@jacklings/host';

/** Frogs that know nothing are briefed by their role's first words alone. */
const unbriefed: StageDefinition = { ...pond, create: (chosen, host) => ({ ...pond.create(chosen, host), briefing: () => ({ knows: '', brief: 'Live.' }) }) };

const frogs = (count: number): Params => ({ settings: {}, cast: Array.from({ length: count }, () => ({ role: 'frog', model: '', prompt: '', count: 1 })), saving: 'medium', minutes: 60 });
const played = (more: SceneOptions & { settings?: Record<string, unknown> } = {}, definition: StageDefinition = unbriefed) => {
  const { settings, params = frogs(1), ...options } = more;
  const time = heldTime(), scene = new Scene(definition, { time, seed: 3, ...options, params: { ...params, settings: { minutes: 0, ...settings } } });
  scene.start();
  time.pass(0);
  return { scene, time };
};
const types = (scene: Scene) => scene.lines.map(line => line.type);
const last = <Type extends Line['type']>(scene: Scene, type: Type) => scene.lines.findLast((line): line is Extract<Line, { type: Type }> => line.type === type)!;
const EPILOGUE = 'Now you have 1 min to talk about what happened, then it is all over.';
const alone = { settings: { epilogue: false } };
const breaking = (how: Partial<ReturnType<StageDefinition['create']>>): StageDefinition => ({ ...pond, create: (chosen, host) => ({ ...pond.create(chosen, host), ...how }) });

test('a scene starts with the things that are there and its first phase, where the stage places its jacklings: each enters and is briefed, then told what its role says, and as its mind wakes what it senses, of the line it entered with', () => {
  const { scene } = played({ params: frogs(2) }, pond);
  assert.deepEqual(types(scene), ['start', 'change', 'enter', 'told', 'told', 'enter', 'told', 'told', 'told', 'told']);
  const [start, begun, enter, briefed, told] = scene.lines, sensed = scene.lines[8];
  assert.deepEqual(start, { type: 'start', t: 0, stage: '', settings: scene.chosen, cast: scene.params.cast, saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 3600 }, { kind: 'epilogue', most: 60, reveals: true, countdown: true }], seed: 3, began: scene.began, blocks: [],
                            things: [{ what: 'block', kind: 'lily', at: [(start as { things: { at: number[] }[] }).things[0]!.at[0], 0, 0] }] });
  assert.deepEqual([begun, enter, briefed, told, sensed], [{ t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } }, { t: 0, type: 'enter', thing: { ...jackling(1), status: 'alive', at: [1, 0, 0] }, of: 1 },
    { t: 0, type: 'told', who: 1, text: scene.stage.briefing(1).knows, of: 2 }, { t: 0, type: 'told', who: 1, text: 'Live.', of: 2 }, { t: 0, type: 'told', who: 1, text: scene.stage.senses!(1), of: 2 }]);
  assert.deepEqual(scene.present().map(({ id, role }) => [id, role]), [[1, 'frog'], [2, 'frog']]);
  assert.throws(() => new Scene(pond, { params: frogs(20), time: heldTime() }), /At most 8 jacklings play the role Frog, not 20\./, 'as many as the role allows');
  assert.equal(played({ edition: { id: 'mia/pond', version: 2, build: 'b' } }).scene.about().stage?.id, 'mia/pond');
  assert.equal(checked([...scene.lines]).length, 10);
  assert.deepEqual(played(alone).scene.phases.map(phase => phase.kind), ['play'], 'a stage leaves out a phase that is switched off');
});

test('a tool is given what it asks for, or the jackling is told what is wrong; an act is written when it begins, and its answer is the last its jackling is told of it', async () => {
  const { scene } = played();
  assert.equal(await scene.act(1, 'hop', { by: 2 }), 'You are at 3 now.');
  assert.equal(await scene.act(1, 'hop', {}), 'By is missing.');
  assert.equal(await scene.act(1, 'hop', { by: 9 }), 'By must be a whole number from -3 to 3.');
  assert.equal(await scene.act(1, 'croak', { text: 'hi', loudness: 'huge' }), 'Loudness must be one of: soft, loud.');
  assert.equal(await scene.act(1, 'hop', { by: '2' }), 'By must be a whole number from -3 to 3.', 'a number written as text is none');
  assert.equal(await scene.act(1, 'croak', { text: 'hi', loudness: ['loud'] }), 'Loudness must be one of: soft, loud.');
  for (const text of [{ text: 'My piece is First Light.' }, [{ type: 'text', text: 'hi' }], 7, true])
    assert.match(await scene.act(1, 'croak', { text, loudness: 'loud' }), /^Text must be plain text/, 'what is no text is refused, never made one');
  assert.equal(await scene.act(1, 'fly', {}), 'There is no "fly" here.');
  assert.equal(await scene.act(7, 'look', {}), 'You are not in this world.');
  assert.deepEqual(scene.lines.slice(5), [
    { t: 0, type: 'act', who: 1, tool: 'hop', args: { by: 2 } },
    { t: 0, type: 'change', thing: jackling(1), now: { at: [3, 0, 0] }, of: 5 },
    { t: 0, type: 'told', who: 1, text: 'You are at 3 now.', of: 5 },
  ], 'a call that is refused before it begins is no act');
  assert.equal(answerOf(scene.lines, 5)!.number, 7);
});

test('what a jackling is told is a line at once, read with its next answer, and ends its wait; told quietly it ends none, and a text worked out when it is read is a line then', async () => {
  const { scene, time } = played({ params: frogs(2) });
  await scene.act(1, 'croak', { text: 'hello' });
  assert.deepEqual(scene.lines.slice(8), [
    { t: 0, type: 'act', who: 1, tool: 'croak', args: { text: 'hello' } },
    { t: 0, type: 'told', who: 2, text: 'Frog 1 croaks: hello', of: 8 },
    { t: 0, type: 'told', who: 1, text: 'You croak.', of: 8 },
  ]);
  assert.equal(await scene.act(2, 'look', {}), `${scene.stage.senses!(2)}\nFrog 1 croaks: hello`);
  const waiting = scene.act(2, 'wait', { seconds: 20 });
  await time.catchUp(4);
  await scene.act(1, 'peek', {});
  await time.catchUp(7);
  await scene.act(1, 'croak', { text: 'again' });
  assert.equal(await waiting, 'You wait.\nIt is second 7 of 3600.\nFrog 1 croaks: again');
  const wait = scene.lines.findIndex(line => line.type === 'act' && line.tool === 'wait'), peek = scene.lines.findIndex(line => line.type === 'act' && line.tool === 'peek');
  assert.deepEqual(scene.lines[wait], { t: 0, type: 'act', who: 2, tool: 'wait', args: { seconds: 20 } });
  assert.deepEqual(scene.lines.filter(line => line.type === 'told' && line.who === 2).slice(-3).map(line => [line.type === 'told' && line.text, 'of' in line && line.of]),
    [['Frog 1 croaks: again', scene.lines.length - 5], ['It is second 7 of 3600.', peek], ['You wait.', wait]]);
});

test('one that ends its turn rests, each time longer, and is then told its senses; anything it is told ends the rest', async () => {
  const { scene, time } = played({ params: frogs(2) });
  const told: [number, string][] = [];
  scene.listeners.push({ told: (jackling, text) => told.push([jackling.id, text]) });
  scene.stopped(1);
  time.pass(4);
  assert.equal(told.length, 0);
  time.pass(1);
  assert.deepEqual(told, [[1, scene.stage.senses!(1)]]);
  scene.stopped(1);
  time.pass(9);
  assert.equal(told.length, 1);
  await scene.act(2, 'croak', { text: 'wake up' });
  assert.equal(told[1]![1], `Frog 2 croaks: wake up\n${scene.stage.senses!(1)}`);
  const croak = scene.lines.findIndex(line => line.type === 'act');
  assert.deepEqual(scene.lines.slice(8), [
    { t: 5, type: 'told', who: 1, text: scene.stage.senses!(1) },
    { t: 14, type: 'act', who: 2, tool: 'croak', args: { text: 'wake up' } },
    { t: 14, type: 'told', who: 1, text: 'Frog 2 croaks: wake up', of: croak },
    { t: 14, type: 'told', who: 1, text: scene.stage.senses!(1) },
    { t: 14, type: 'told', who: 2, text: 'You croak.', of: croak },
  ]);
});

test('one that dies comes back as itself with its chat, or is followed by a copy of it, or with the last gone its phase ends, and so each after it that nobody is in: the scene reads it in what the stage writes', async () => {
  const back = played({ settings: { comesBack: true } });
  const woke: Mind[] = [];
  back.scene.listeners.push({ woke: jackling => woke.push(jackling) });
  assert.equal(await back.scene.act(1, 'drown', {}), 'You go under.');
  back.time.pass(0);
  assert.deepEqual(woke, [], 'it comes back with the chat it had');
  assert.deepEqual(back.scene.lines.slice(-5), [
    { t: 0, type: 'act', who: 1, tool: 'drown', args: {} },
    { t: 0, type: 'change', thing: jackling(1), now: { status: 'dead' }, of: 5 },
    { t: 0, type: 'exit', thing: jackling(1), of: 5 },
    { t: 0, type: 'enter', thing: { ...jackling(1), status: 'alive', at: [1, 0, 0] }, of: 5 },
    { t: 0, type: 'told', who: 1, text: 'You go under.', of: 5 },
  ], 'it enters again of its death');

  const followed = played({ settings: { comesBack: false, followed: true } });
  await followed.scene.act(1, 'drown', {});
  followed.time.pass(0);
  assert.deepEqual(followed.scene.present().map(({ id, role }) => [id, role]), [[2, 'frog']], 'the copy has the role of the one it follows');
  assert.equal(thingOf(followed.scene.things, jackling(1)), undefined, 'the dead one is gone');
  const copied = followed.scene.lines.findLastIndex(line => line.type === 'enter');
  assert.deepEqual(followed.scene.lines.at(-1), { t: 0, type: 'told', who: 2, text: followed.scene.stage.senses!(2), of: copied }, 'as its mind wakes, it is told what it senses');

  const lastOne = played({ settings: { comesBack: false } });
  await lastOne.scene.act(1, 'drown', {});
  lastOne.time.pass(0);
  assert.deepEqual([lastOne.scene.ended?.why, lastOne.scene.ended?.by], ['Nobody won.', 'empty']);
  assert.deepEqual(lastOne.scene.lines.slice(-2).map(line => line.type === 'change' && line.now), [{ phase: 'epilogue', why: 'The last jackling is gone.' }, { ended: 'Nobody won.' }],
    'with nobody left the play ends, and the epilogue, which nobody is in either, ends at once: the scene ends as the stage says it came out');
  assert.equal(await lastOne.scene.act(1, 'look', {}), 'The world has ended.');
});

test('when the play\'s time is up the epilogue begins, of no line: everyone is told its words, of its line, and has its tools; after it the scene ends as the stage says it came out', async () => {
  const { scene, time } = played({ params: frogs(2), settings: { minutes: 1 } });
  time.pass(59);
  assert.deepEqual([scene.phase(), scene.left()], ['play', 1]);
  time.pass(1);
  assert.equal(scene.phase(), 'epilogue');
  const told = `The pond froze over. ${EPILOGUE}`;
  assert.deepEqual(scene.lines.slice(8), [
    { t: 60, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'The pond froze over.' } },
    { t: 60, type: 'told', who: 1, text: told, of: 8 },
    { t: 60, type: 'told', who: 2, text: told, of: 8 },
  ], 'the stage gives its own reason when the time is up');
  assert.equal(await scene.act(1, 'look', {}), `${scene.stage.senses!(1)}\n${told}`);
  assert.equal(last(scene, 'told').text, scene.stage.senses!(1));
  assert.equal(scene.endsAt(), 120);
  time.pass(60);
  assert.deepEqual(scene.ended, { why: 'Nobody won.', by: 'time' });
  assert.deepEqual(scene.about().ended, scene.ended);
  assert.deepEqual(last(scene, 'change').now, { ended: 'Nobody won.' });
});

test('a stage ends its phase by its rules: inside a tool, when the tool is answered, of the act; the last ends the scene; a stage without words for the time has the scene\'s', async () => {
  const none = played(alone);
  assert.equal(await none.scene.act(1, 'win', {}), 'You win.');
  assert.equal(none.scene.ended, null, 'not inside the tool');
  none.time.pass(0);
  assert.deepEqual(none.scene.ended, { why: 'Frog 1 has won.', by: 'stage' });
  assert.deepEqual(none.scene.lines.slice(-2), [{ t: 0, type: 'told', who: 1, text: 'You win.', of: 5 }, { t: 0, type: 'change', thing: STAGE, now: { ended: 'Frog 1 has won.' } }],
    'the tool that ended it is still answered');

  const { scene, time } = played();
  time.pass(10);
  await scene.act(1, 'win', {});
  time.pass(0);
  assert.deepEqual([scene.lines.slice(-2), scene.endsAt()], [[{ t: 10, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'Frog 1 has won.' }, of: 5 },
    { t: 10, type: 'told', who: 1, text: `Frog 1 has won. ${EPILOGUE}`, of: 7 }], 70]);

  const plain = played({ settings: { minutes: 1.5 } }, { ...pond, create: (chosen, host) => ({ ...pond.create(chosen, host), ends: undefined }) });
  plain.time.pass(90);
  assert.deepEqual(last(plain.scene, 'change').now, { phase: 'epilogue', why: 'The time was up after 1 min 30 s.' });
});

test('ended by hand, the phase ends and the next begins; ended so in the last, the scene ends; cut off, it ends at once', () => {
  const { scene } = played();
  scene.stop();
  assert.deepEqual([scene.phase(), scene.ended, last(scene, 'change').now], ['epilogue', null, { phase: 'epilogue', why: 'Ended by hand.' }]);
  scene.stop();
  assert.deepEqual(scene.ended, { why: 'Nobody won.', by: 'stage' });
  const direct = played();
  direct.scene.end('The recorder was closed.');
  assert.deepEqual([direct.scene.ended, direct.scene.phase(), types(direct.scene).at(-1)], [{ why: 'The recorder was closed.', by: 'hand' }, 'play', 'change']);
  const now = played();
  now.scene.end();
  assert.deepEqual([now.scene.ended, now.scene.phase()], [{ why: 'Ended by hand.', by: 'hand' }, 'play'], 'not as its stage would say it came out');
});

test('one that wakes in a phase is told its words after its role\'s, of the line that began it, then what it senses, and its mind hears all that first: the briefing, then the senses', async () => {
  const { scene, time } = played({ settings: { comesBack: false, followed: true } });
  const first: unknown[] = [];
  scene.listeners.push({ woke: (_, briefing, senses) => first.push([briefing, senses]) });
  await scene.act(1, 'drown', {});
  scene.stop();
  const begun = scene.lines.findLastIndex(line => line.type === 'change' && line.thing.what === 'stage');
  time.pass(0);
  const talk = scene.stage.opening(2);
  const entered = scene.lines.findLastIndex(line => line.type === 'enter'), seen = scene.stage.senses!(2);
  assert.deepEqual(scene.lines.slice(-2), [{ t: 0, type: 'told', who: 2, text: talk, of: begun }, { t: 0, type: 'told', who: 2, text: seen, of: entered }]);
  assert.deepEqual(first, [[{ knows: scene.stage.briefing(2).knows, brief: `Live.\n${talk}` }, seen]]);
});

test('in a phase with a countdown, the scene tells its jacklings nothing of the time: the stage reads what is left', async () => {
  const { scene, time } = played({}, { ...pond, phases: () => [{ kind: 'play', most: 120, countdown: true, verbs: ['look', 'wait'] }] });
  time.pass(40);
  assert.doesNotMatch(await scene.act(1, 'look', {}), /left\.$/);
  assert.equal(await scene.act(1, 'fly', {}), 'There is no "fly" here.');
  assert.equal(scene.left(), 80);
});

test('a tool that breaks is answered, whoever keeps the scene hears why, and the scene goes on; a stage that breaks elsewhere ends its scene with the reason, which the scene writes', async () => {
  const { scene } = played();
  const broke: unknown[][] = [];
  scene.listeners.push({ broke: (error, at) => broke.push([error, at]) });
  assert.equal(await scene.act(1, 'slip', {}), 'That did not work.');
  assert.deepEqual(broke.map(([, at]) => at), [{ who: 1, tool: 'slip' }]);
  assert.match(String(broke[0]![0]), /The bank is slippery\./);
  assert.deepEqual([scene.ended, last(scene, 'told')], [null, { t: 0, type: 'told', who: 1, text: 'That did not work.', of: 5 }]);

  let woke = false;
  const broken = played({}, breaking({ senses() { if (woke) throw new Error('No senses today.'); woke = true; return 'Mud.'; } }));
  const ended: string[] = [];
  broken.scene.listeners.push({ ended: why => ended.push(why), broke: error => ended.push(error.split('\n')[0]!) });
  broken.scene.stopped(1);
  broken.time.pass(5);
  assert.deepEqual([broken.scene.ended?.why, broken.scene.ended?.by, ended], ['The stage broke: No senses today.', 'broke', ['Error: No senses today.', 'The stage broke: No senses today.']]);
  assert.deepEqual(broken.scene.lines.at(-1), { t: 5, type: 'change', thing: STAGE, now: { ended: 'The stage broke: No senses today.' } });
});

test('a line of a stage that would make the record unsound is refused where it is written, and ends the scene as broken with the reason; nothing of it is kept', async () => {
  const { scene } = played();
  assert.equal(await scene.act(1, 'dig', {}), 'That did not work.');
  assert.deepEqual([scene.ended?.why, scene.ended?.by], ['The stage broke: Line 6 (exit): block treasure is not there.', 'broke']);
  assert.deepEqual(scene.lines.slice(5).map(line => line.type), ['act', 'change']);
  assert.equal(checked([...scene.lines]).length, 7);
});

test('after an act is answered, what its own jackling is told is of another line: the stage that tells it of the act breaks', async () => {
  const { scene, time } = played();
  await scene.act(1, 'nag', {});
  time.pass(1);
  assert.equal(scene.ended?.why, 'The stage broke: Act 5 is answered: what jackling 1 is told now is of another line.');
});

test('a secret tool\'s act and its answer are kept from viewers until a phase that reveals begins', async () => {
  const { scene } = played();
  await scene.act(1, 'roll', {});
  assert.deepEqual(scene.lines.slice(5).map(line => [line.type, 'secret' in line && line.secret]), [['act', true], ['told', true]]);
  assert.equal(scene.lines.slice(5).filter(line => viewedAfter(scene.lines).sees(line)).length, 0);
  assert.equal(toldOf(scene.lines, 5).length, 1);
  scene.stop();
  assert.equal(scene.lines.filter(line => viewedAfter(scene.lines).sees(line)).length, scene.lines.length);
});

test('whoever keeps a scene hears of each line, and when what it says of itself or its jacklings changed', async () => {
  const time = heldTime(), scene = new Scene(pond, { time, seed: 3, params: { ...frogs(1), ...alone } });
  const heard: string[] = [];
  scene.listeners.push({ line: (line, number) => heard.push(`${number} ${line.type}`), changed: what => heard.push(`(${what})`) });
  scene.start();
  time.pass(0);
  await scene.act(1, 'win', {});
  time.pass(0);
  assert.deepEqual(heard, ['(about)', '(jacklings)', '0 start', '1 change', '2 enter', '(jacklings)', '3 told', '4 told', '5 told', '6 act', '7 told', '8 change', '(about)']);
});

test('a stage that breaks as it says what is there, or as its first phase begins, ends its scene there: nobody is woken, and the record still begins with its start', () => {
  for (const how of [{ begins() { throw new Error('Rotten.'); } }, { scenery() { throw new Error('Rotten.'); } }]) {
    const time = heldTime(), scene = new Scene(breaking(how), { time, params: frogs(2) });
    const heard: string[] = [];
    scene.listeners.push({ woke: () => heard.push('woke'), ended: () => heard.push('ended') });
    scene.start();
    time.pass(0);
    const why = 'The stage broke: Rotten.';
    assert.deepEqual([scene.ended?.why, scene.ended?.by, heard], [why, 'broke', ['ended']]);
    assert.deepEqual([scene.lines[0]!.type, scene.lines.at(-1), scene.lines.some(line => line.type === 'enter' || line.type === 'told')], ['start', { t: 0, type: 'change', thing: STAGE, now: { ended: why } }, false]);
  }
});

test('a span of time is said in minutes and seconds', () => {
  assert.deepEqual([0, 45, 60, 125, 600].map(timeSaid), ['0 s', '45 s', '1 min', '2 min 5 s', '10 min']);
});

test('a phase waits while one of its own line runs: the stage begins it, it offers its verbs alone, its line goes on, and when it is through the phase goes on with the time it had left; the stage is told which phases go on', async () => {
  const runs: Run[] = [];
  const nested: StageDefinition = {
    ...pond,
    phases: () => [{ kind: 'play', most: 300, verbs: ['look', 'ring', 'wait'], phases: [{ kind: 'meeting', most: 60, verbs: ['hush'] }, { kind: 'vote', most: 30, verbs: ['look'], notNow: 'They vote now.' }] }],
    create(chosen, host) {
      const made = unbriefed.create(chosen, host);
      return {
        ...made,
        begins: (phase, why, run) => {
          runs.push(run);
          if (!run.resumed) made.begins?.(phase, why, run);
        },
        act(who, tool, args, line) {
          if (tool === 'ring') { host.begin('meeting', 'The bell rang.'); return { told: 'You ring.' }; }
          if (tool === 'hush') { host.end('meeting', 'Hushed.'); return { told: 'Hush.' }; }
          return made.act(who, tool, args, line);
        },
      };
    },
  };
  const { scene, time } = played({}, nested);
  time.pass(100);
  await scene.act(1, 'ring', { seconds: 1 });
  time.pass(0);
  assert.deepEqual([scene.phase(), scene.left(), await scene.act(1, 'ring', { seconds: 1 })], ['meeting', 60, 'You cannot do that now. What you can do: hush.']);
  time.pass(10);
  await scene.act(1, 'hush', {});
  time.pass(0);
  assert.deepEqual([scene.phase(), await scene.act(1, 'ring', { seconds: 1 })], ['vote', 'They vote now. What you can do: look.'], 'in the phase\'s own words');
  time.pass(30);
  const phases = scene.lines.filter(line => line.type === 'change' && line.thing.what === STAGE.what).map(line => line.type === 'change' && line.now);
  assert.deepEqual(phases, [{ phase: 'play' }, { phase: 'meeting', why: 'The bell rang.' }, { phase: 'vote', why: 'Hushed.' }, { phase: 'play', left: 200, why: 'The pond froze over.' }]);
  assert.deepEqual([scene.phase(), scene.left()], ['play', 200]);
  assert.deepEqual(runs, [
    { going: ['play'], resumed: false, left: 300 }, { going: ['play', 'meeting'], resumed: false, left: 60 },
    { going: ['play', 'vote'], resumed: false, left: 30 }, { going: ['play'], resumed: true, left: 200 },
  ]);
  assert.equal(checked(scene.lines), scene.lines);
});

test('a line goes past a phase whose starts does not hold; the stage may not begin a phase that is not in the scene', async () => {
  let found = false;
  const lined: StageDefinition = {
    ...pond,
    phases: chosen => [{ kind: 'play', most: 300, verbs: ['ring', 'wait'] }, { kind: 'guess', most: 60, starts: true, verbs: ['wait'] }, ...chosen.epilogue ? [{ kind: 'epilogue', most: 60, verbs: ['wait'] }] : [], { kind: 'interview', most: 60, verbs: ['wait'] }],
    create(chosen, host) {
      const made = unbriefed.create(chosen, host);
      return { ...made, starts: () => found, act(who, tool, args, line) {
        if (tool === 'ring') { host.begin('epilogue', 'Rung.'); return { told: 'You ring.' }; }
        return made.act(who, tool, args, line);
      } };
    },
  };
  const skipped = played({ settings: { epilogue: false } }, lined), faults: string[] = [];
  skipped.scene.listeners.push({ broke: why => faults.push(why) });
  await skipped.scene.act(1, 'ring', { seconds: 1 });
  skipped.time.pass(0);
  assert.match(faults.join(), /The stage begins the phase "epilogue", which is not in this scene's phases\./);
  assert.equal(skipped.scene.phase(), 'play');
  const { scene, time } = played({}, lined);
  time.pass(300);
  assert.equal(scene.phase(), 'epilogue');
  found = true;
  const again = played({}, lined);
  again.time.pass(300);
  assert.equal(again.scene.phase(), 'guess');
  assert.deepEqual(skipped.scene.phases.map(phase => phase.kind), ['play', 'guess', 'interview']);
});

test('a name the params give is the name of the jackling it is given to, in order; one without is drawn a name of the list, by the scene\'s chance, and the world is the same either way', () => {
  const given = (names: string[]) => played({ params: { settings: {}, cast: [{ role: 'frog', model: '', prompt: '', count: 2, names }], saving: 'medium', minutes: 60 } }, pond).scene;
  const [mia, none] = [given(['Mia']), given([])], drawn = mia.present()[1]!.name;
  assert.deepEqual(mia.present().map(one => one.name), ['Mia', drawn]);
  assert.ok(NAMES.includes(String(drawn)) && !String(drawn).startsWith('M'));
  assert.deepEqual(given(['Mia']).present().map(one => one.name), ['Mia', drawn], 'by the scene\'s chance');
  assert.deepEqual(none.lines.filter(line => line.type === 'told').map(line => line.type === 'told' && line.text), mia.lines.filter(line => line.type === 'told').map(line => line.type === 'told' && line.text));
});

test('a tool says nothing of phases; used where its phase does not offer it, it is refused, and the act and its refusal are lines like any other', async () => {
  const { scene } = played();
  assert.equal(scene.tools(1).hop!.about, 'Hop along the bank.');
  scene.stop();
  await scene.act(1, 'look', {});
  const from = scene.lines.length;
  const refused = 'You cannot do that now. What you can do: look, croak, wait.';
  assert.equal(await scene.act(1, 'hop', { by: 1 }), refused);
  assert.deepEqual(scene.lines.slice(from), [{ t: 0, type: 'act', who: 1, tool: 'hop', args: { by: 1 } }, { t: 0, type: 'told', who: 1, text: refused, refused: true, of: from }]);
});
