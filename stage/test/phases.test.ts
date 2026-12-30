// Phases as a stage's rules see them: which run, which wait, and the timers of each run.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { usualParams } from '@jacklings/host';
import { BLOCK, answer, defineStage, leave, quiet, timeSaid, trait, wait, type Stage } from '../src/index.ts';

const floor = trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }));

function belfry() {
  const heard: string[] = [], said = (stage: Stage, what: string) => heard.push(`${stage.time} ${what}`);
  const ring = trait.verb('ring', 'Ring.', () => ({ does: stage => (stage.begin('meeting', 'Rung.'), { told: 'Rung.' }) }));
  const hush = trait.verb('hush', 'Hush.', () => ({ does: stage => (stage.end('meeting', 'Hushed.'), { told: 'Hush.' }) }));
  const early = trait.verb('early', 'Too early.', () => ({ does: stage => (stage.phase('meeting'), { told: 'Set.' }) }));
  const burn = trait.verb('burn', 'Burn.', () => ({ does: stage => (stage.set({ fire: true }), { told: 'It burns.' }) }));
  const douse = trait.verb('douse', 'Douse.', () => ({ does: stage => (stage.set({ fire: null }), { told: 'It is out.' }) }));
  const calm = trait.verb('calm', 'Calm.', () => ({ does: stage => (stage.end('alarm', 'Calm.'), { told: 'Calm.' }) }));
  const definition = defineStage({
    title: 'Belfry', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are in a belfry.' } },
    phases: () => [{
      kind: 'play', most: 300, verbs: [ring(), early(), burn(), douse()], begins: stage => stage.phase('play').every(10, () => said(stage, 'tick')),
      opening: stage => (stage.resumed ? 'Play goes on.' : 'Play.'),
      phases: [
        { kind: 'meeting', most: 60, verbs: [hush()], begins: stage => stage.phase('meeting').after(30, () => said(stage, 'late')) },
        { kind: 'alarm', most: 60, verbs: [calm()], starts: stage => (stage.fact('fire') ? 'Fire!' : undefined) },
      ],
    }],
    things: [floor()],
    on: {
      appears(stage) {
        stage.place('floor', [0, 0, -1]);
        stage.jacklings[0]!.enter([0, 0]);
      },
    },
  });
  return { definition, heard };
}

test('a phase\'s timers belong to its run: they wait while one of its line runs, and a phase begun again starts with none of its last run\'s', async () => {
  const { definition, heard } = belfry();
  const { act, pass, phase, lines } = played(definition);
  pass(25);
  await act(1, 'ring');
  pass(0);
  assert.equal(phase(), 'meeting');
  pass(10);
  await act(1, 'hush');
  pass(0);
  assert.equal(phase(), 'play');
  await act(1, 'ring');
  pass(0);
  pass(29);
  assert.deepEqual(heard, ['10 tick', '20 tick']);
  pass(1);
  assert.deepEqual(heard, ['10 tick', '20 tick', '65 late']);
  await act(1, 'hush');
  pass(5);
  assert.deepEqual(heard.slice(3), ['70 tick']);
  assert.ok(lines.some(line => line.type === 'told' && line.text === 'Play goes on.'), 'resumed, the play\'s opening says so');
});

test('a stage sets a phase\'s timers only while it goes on', async () => {
  const { act } = played(belfry().definition);
  assert.equal(await act(1, 'early'), 'That did not work.');
});

test('a phase of another\'s line begins as its starts comes to hold, not again while it goes on holding', async () => {
  const { act, pass, phase } = played(belfry().definition);
  const did = async (verb: string) => { await act(1, verb); pass(0); return phase(); };
  assert.equal(await did('burn'), 'alarm');
  assert.equal(await did('calm'), 'play');
  pass(15);
  assert.equal(phase(), 'play', 'the fire still burns, and the alarm was given');
  assert.equal(await did('douse'), 'play');
  assert.equal(await did('burn'), 'alarm');
});

function aftermath(everyone?: true) {
  const drown = trait.verb('drown', 'Drown.', () => ({ does: (_stage, me) => (me.die('drowned', 'You drown.'), { told: '' }) }));
  const shout = trait.verb('shout', 'Shout.', () => ({ does: (stage, me) => {
    for (const other of stage.present()) if (other !== me) stage.tell(other, 'Someone shouts.');
    return { told: 'You shout.' };
  } }));
  return defineStage({
    title: 'Aftermath', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 3, most: 3, brief: 'You are here.' } },
    phases: () => [
      { kind: 'play', most: 300, verbs: [drown(), leave(), wait()] },
      { kind: 'epilogue', most: 60, verbs: [shout(), wait()], ends: quiet(), opening: 'You have a while to talk it over.', ...everyone && { everyone } },
      { kind: 'interview', most: 180, verbs: [answer(), wait()], ends: quiet(), opening: 'Why?', ...everyone && { everyone } },
    ],
    things: [floor()],
    on: {
      appears(stage) {
        for (let x = -3; x <= 3; x++) stage.place('floor', [x, 0, -1]);
        stage.jacklings.forEach((one, at) => one.enter([at - 1, 0]));
      },
    },
  });
}

/** Each ends its turn, reads what it was told then, and ends its turn again: quiet. */
function hush(scene: ReturnType<typeof played>, who: number[]) {
  for (const one of who) scene.rest(one);
  scene.pass(0);
  for (const one of who) scene.rest(one);
}

test('a phase for everyone brings back who died or left, where it was last, alive, with its chat; it ends when all are quiet, and the next for everyone has them all too', async () => {
  const scene = played(aftermath(true)), { act, pass, phase, present, stop, ended, lines } = scene;
  await act(1, 'drown');
  await act(2, 'leave');
  pass(0);
  assert.deepEqual(present().map(one => one.id), [3]);
  stop();
  pass(0);
  assert.deepEqual([phase(), present().map(one => one.id)], ['epilogue', [1, 2, 3]]);
  const back = lines.filter(line => line.type === 'enter' && line.thing.what === 'jackling').slice(-2).map(line => line.type === 'enter' && [line.thing.id, line.thing.status, line.thing.at]);
  assert.deepEqual(back, [[1, 'alive', [-1, 0, 0]], [2, 'alive', [0, 0, 0]]]);
  for (const who of [1, 2, 3]) assert.ok(lines.some(line => line.type === 'told' && line.who === who && line.text.endsWith('to talk it over.')), `${who} is told the epilogue's words`);
  for (const who of [1, 2, 3]) scene.rest(who);
  pass(0);
  scene.rest(1);
  scene.rest(2);
  void act(3, 'wait');
  await scene.settled();
  pass(0);
  assert.equal(phase(), 'interview', 'one waiting and two whose turns ended: all are quiet');
  for (const who of [1, 2, 3]) await act(who, 'answer', { text: 'Because.' });
  hush(scene, [1, 2, 3]);
  pass(0);
  assert.deepEqual(ended(), { why: 'All were quiet.', by: 'stage' });
  assert.ok(!lines.some(line => line.type === 'told' && /quiet|done/.test(line.text)), 'nobody is told how a part ends');
});

test('one who speaks wakes those who hear it, and the quiet must hold for all at once; the time still ends a part', async () => {
  const scene = played(aftermath()), { act, pass, phase, stop } = scene;
  stop();
  pass(0);
  hush(scene, [1, 2]);
  pass(0);
  assert.equal(phase(), 'epilogue');
  await act(3, 'shout');
  scene.rest(3);
  pass(0);
  assert.equal(phase(), 'epilogue', 'those who heard it are awake');
  for (const who of [1, 2]) scene.rest(who);
  pass(0);
  assert.equal(phase(), 'interview');
  pass(180);
  assert.deepEqual(scene.ended(), { why: 'The time was up after 3 min.', by: 'time' });
});

test('a part not for everyone goes on with those in the world; with nobody left, the play ends and a part for everyone brings all back', async () => {
  const some = played(aftermath());
  await some.act(1, 'drown');
  some.stop();
  some.pass(0);
  assert.deepEqual([some.phase(), some.present().map(one => one.id)], ['epilogue', [2, 3]]);
  hush(some, [2, 3]);
  some.pass(0);
  assert.equal(some.phase(), 'interview');
  assert.equal(await some.act(1, 'answer', { text: 'Me?' }), 'You are not in this world.');

  const none = played(aftermath(true));
  for (const who of [1, 2, 3]) await none.act(who, 'drown');
  none.pass(0);
  assert.deepEqual([none.phase(), none.present().map(one => one.id), none.ended()], ['epilogue', [1, 2, 3], null]);
  assert.ok(none.lines.some(line => line.type === 'change' && line.now.phase === 'epilogue' && line.now.why === 'The last jackling is gone.'));
});

test('a phase\'s timer stops while one of its line runs: a stage that tells the time left every so often skips the meeting', async () => {
  const ring = trait.verb('ring', 'Ring.', () => ({ does: stage => (stage.begin('meeting', 'Rung.'), { told: 'Rung.' }) }));
  const definition = defineStage({
    title: 'Clock', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 2, most: 2, brief: 'You are in a hall.' } },
    phases: () => [{
      kind: 'play', most: 90, verbs: [ring(), wait()], phases: [{ kind: 'meeting', most: 40, verbs: [wait()] }],
      begins: stage => stage.phase('play').every(30, () => { for (const body of stage.present()) stage.tell(body, `Time left: ${timeSaid(Math.round(stage.left!))}.`); }),
    }],
    things: [floor()],
    on: {
      appears(stage) {
        stage.place('floor', [0, 0, -1]);
        stage.place('floor', [1, 0, -1]);
        stage.jacklings[0]!.enter([0, 0]);
        stage.jacklings[1]!.enter([1, 0]);
      },
    },
  });
  const { act, pass, lines } = played(definition, { params: { settings: {}, cast: [{ role: 'jackling', model: 'a/b', prompt: '', count: 2 }], saving: 'medium', minutes: 60 } });
  const told = () => lines.filter(line => line.type === 'told' && line.text.startsWith('Time left')).map(line => `${line.t} ${(line as { who: number }).who} ${(line as { text: string }).text}`);
  pass(30);
  await act(1, 'ring');
  pass(0);
  pass(40);
  pass(60);
  assert.deepEqual(told(), ['30 1 Time left: 1 min.', '30 2 Time left: 1 min.', '100 1 Time left: 30 s.', '100 2 Time left: 30 s.'], 'not at the end, and not while the meeting runs');
});

test('a jackling knows what its role says first, then the prompt the person gave it: neither takes the other\'s place', () => {
  const definition = defineStage({
    title: 'Room', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 3, knows: 'You are in a room.', brief: 'Hello.' }, guest: { title: 'Guest', least: 0, most: 1 } },
    phases: () => [{ kind: 'play', most: 60, verbs: [wait()] }],
    things: [floor()],
    on: { appears(stage) { stage.place('floor', [0, 0, -1]); for (const one of stage.jacklings) one.enter([0, 0]); } },
  });
  const cast = [{ role: 'jackling', model: 'a/b', prompt: 'You like red.', count: 1 }, { role: 'jackling', model: 'a/b', prompt: '', count: 1 }, { role: 'guest', model: 'a/b', prompt: 'You are new.', count: 1 }];
  const { scene } = played(definition, { params: { settings: {}, cast, saving: 'medium', minutes: 60 } });
  assert.deepEqual([1, 2, 3].map(who => scene.stage.briefing(who).knows), ['You are in a room.\n\nYou like red.', 'You are in a room.', 'You are new.']);
});

test('a first cast has as many of each role as usually play it, else as few as may; a role of none is left out, and usual lies between least and most', () => {
  const stage = (usual?: number) => defineStage({
    title: 'Room', about: 'A room.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { guest: { title: 'Guest', least: 1, most: 5, ...usual !== undefined && { usual } }, host: { title: 'Host', least: 1, most: 1 }, ghost: { title: 'Ghost', least: 0, most: 1 } },
    things: [floor()], phases: () => [{ kind: 'play', most: 60, verbs: [wait()] }],
  });
  assert.deepEqual(usualParams(stage(3), 'm').cast.map(({ role, count }) => [role, count]), [['guest', 3], ['host', 1]]);
  assert.deepEqual(usualParams(stage(), 'm').cast.map(({ role, count }) => [role, count]), [['guest', 1], ['host', 1]]);
  assert.throws(() => stage(6), /The role "guest" is played by 1 to 5, usually 6/);
  assert.throws(() => stage(0), /The role "guest" is played by 1 to 5, usually 0/);
});

test('a scene runs the minutes the person set and not a second more, whatever phase goes on: a phase without a most lasts until then, and the stage shares the minutes out and knows what is left', () => {
  const seen: string[] = [];
  const definition = defineStage({
    title: 'Room', about: 'A room.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 3, least: 2 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are in a room.' } },
    things: [floor()],
    phases: (_chosen, minutes) => [
      { kind: 'play', most: minutes * 60 - 60, verbs: [wait()], begins: stage => seen.push(`play ${stage.minutes} ${stage.left} ${stage.sceneLeft}`) },
      { kind: 'talk', verbs: [wait()], begins: stage => seen.push(`talk ${stage.left} ${stage.sceneLeft}`) },
    ],
    on: { appears(stage) { stage.place('floor', [0, 0, -1]); stage.jacklings[0]!.enter([0, 0]); } },
  });
  const params = (minutes: number) => ({ settings: {}, cast: [{ role: 'jackling', model: 'a/b', prompt: '', count: 1 }], saving: 'medium' as const, minutes });
  const { pass, lines, phase, ended } = played(definition, { params: params(4) });
  assert.deepEqual([(lines[0] as { minutes: number }).minutes, (lines[0] as { phases: unknown }).phases], [4, [{ kind: 'play', most: 180 }, { kind: 'talk' }]]);
  pass(180);
  assert.equal(phase(), 'talk');
  pass(59);
  assert.equal(ended(), null);
  pass(1);
  assert.deepEqual(ended(), { why: 'The time was up after 4 min.', by: 'time' });
  assert.deepEqual(seen, ['play 4 180 240', 'talk 60 60']);
  assert.throws(() => played(definition, { params: params(1) }), /runs a whole number of minutes, at least 2, not 1/);
  assert.equal(usualParams(definition, '').minutes, 3);
  assert.throws(() => defineStage({ ...definition, minutes: { usual: 1, least: 2 }, roles: {}, phases: () => [] } as never), /1 ≤ least ≤ usual/);
});

test('a stage says what it is on its card, with a teaser: one short line', () => {
  const definition = { title: 'Pond', about: 'A pond.', teaser: 'Who jumps in first?', rules: [], ends: '', minutes: { usual: 1, least: 1 }, settings: {}, phases: () => [{ kind: 'play', verbs: [] }] };
  assert.equal(defineStage(definition).teaser, 'Who jumps in first?');
  assert.throws(() => defineStage({ ...definition, teaser: undefined } as never), /Its teaser is one short line of at most 10 words\./);
  assert.equal(defineStage({ ...definition, watch: 'Watch who jumps in first, and who only says so.' }).watch, 'Watch who jumps in first, and who only says so.');
  assert.ok(!('watch' in defineStage(definition)));
  for (const watch of ['', 'One line.\nAnother.', 'Long. '.repeat(60)]) assert.throws(() => defineStage({ ...definition, watch }), /Its watch is one to three sentences on what to watch for, at most 300 characters\./);
  assert.throws(() => defineStage({ ...definition, teaser: 'A pond, some frogs, a heron, and nobody who tells them anything.' }), /at most 10 words/);
  assert.throws(() => defineStage({ ...definition, about: '' }), /It says nothing of what it is/);
});
