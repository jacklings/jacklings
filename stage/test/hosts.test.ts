// A host: an AI an `ai` setting gives, outside the world, which takes part in a phase with the jacklings.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { usual } from '@jacklings/host';
import { figuresOf, jacklingsOf } from '@jacklings/record';
import { BLOCK, allDid, answer, defineStage, trait, wait, type HostOf, type PhaseOf } from '../src/index.ts';

const floor = trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }));
const SETTINGS = { guide: { type: 'ai', title: 'Guide', hint: 'Who talks with them.' } } as const;

const talk = trait.phase('talk', 'A guide talks with everyone.', () => ({ phase: {
  most: 120, verbs: [answer(), wait()], opening: 'The guide wants to talk with you.',
  quieted: stage => stage.tellHost('Everyone is quiet.'),
  host: {
    setting: 'guide', knows: 'You are a guide.', brief: stage => `Here are ${stage.jacklings.length}. ${stage.endings.join(' ')}`,
    tools: {
      ask: { about: 'Ask everyone.', args: { text: { type: 'text' } }, look: { icon: 'mic', words: 'text' },
             does: (stage, { text }) => { for (const one of stage.present()) stage.tell(one, `${stage.hostName}: ${text}`); return { told: 'They heard you.' }; } },
      end: { about: 'End the talk.', args: {}, does: stage => (stage.end('talk', 'The guide said goodbye.'), { told: 'Goodbye.' }) },
    },
  },
} }));

const tour = defineStage({
  title: 'Tour', about: 'A floor.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: SETTINGS,
  roles: { jackling: { title: 'Jackling', least: 2, most: 3, brief: 'You are here.' } },
  things: [floor()],
  phases: () => [
    { kind: 'walk', most: 60, verbs: [wait()] },
    talk(),
  ],
  on: { appears(stage) { for (let x = 0; x < 3; x++) stage.place('floor', [x, 0, -1]); stage.jacklings.forEach((one, at) => one.enter([at, 0])); } },
});

const params = { settings: { guide: 'some/model' }, cast: [{ role: 'jackling', model: 'a/b', prompt: '', count: 2 }], saving: 'medium' as const, minutes: 60 };

test('an ai setting is a model, none as usual; the host it gives enters the record as a mind with no place, is briefed, and is a member by its setting', () => {
  assert.deepEqual(usual(SETTINGS), { guide: '' });
  const { scene, stop, pass, lines } = played(tour, { params });
  assert.equal(scene.jacklings.length, 2);
  stop();
  pass(0);
  const entered = lines.find(line => line.type === 'enter' && line.thing.what === 'host');
  assert.deepEqual(entered?.type === 'enter' && entered.thing, { what: 'host', id: 3, name: 'Guide', setting: 'guide' });
  assert.deepEqual(scene.jacklings.at(-1), { number: 3, name: 'Guide', model: 'some/model', setting: 'guide', look: scene.jacklings.at(-1)!.look });
  assert.deepEqual(lines.filter(line => line.type === 'told' && line.who === 3).map(line => line.type === 'told' && line.text), ['You are a guide.', 'Here are 2. Ended by hand.']);
  assert.deepEqual(Object.keys(scene.tools(3)), ['ask', 'end'], 'it has its own tools, none of the jacklings\'');
  assert.ok(!('ask' in scene.tools(1)));
});

test('the host speaks to the jacklings, is told when all of them are quiet, and ends its phase with its tool', async () => {
  const { scene, act, rest, stop, pass, lines, ended } = played(tour, { params });
  stop();
  pass(0);
  assert.equal(await act(3, 'ask', { text: 'What did you see?' }), 'They heard you.');
  const asked = lines.findIndex(line => line.type === 'act' && line.who === 3);
  assert.deepEqual(lines.filter(line => line.type === 'told' && line.of === asked && line.who !== 3).map(line => line.type === 'told' && [line.who, line.text]), [[1, 'Guide: What did you see?'], [2, 'Guide: What did you see?']]);
  assert.match(await act(1, 'answer', { text: 'A floor.' }), /^Your answer is heard\./);
  assert.ok(lines.some(line => line.type === 'told' && line.who === 3 && line.text === `${scene.jacklings[0]!.name} answers: "A floor."`), 'the host hears the answers, by name');
  assert.ok(lines.some(line => line.type === 'told' && line.who === 2 && /answers: "A floor\."$/.test(line.text)), 'and so does everyone else');
  const quietTold = () => lines.filter(line => line.type === 'told' && line.who === 3 && line.text === 'Everyone is quiet.').length;
  for (const who of [1, 2]) rest(who);
  pass(0);
  for (const who of [1, 2]) rest(who);
  pass(0);
  assert.equal(quietTold(), 1, 'all quiet: the host is told so');
  rest(3);
  pass(0);
  assert.equal(quietTold(), 1, 'the host itself going quiet tells it nothing');
  assert.equal(scene.phase(), 'talk', 'the quiet alone ends nothing: the host decides');
  assert.equal(await act(3, 'end'), 'Goodbye.');
  pass(0);
  assert.deepEqual(ended(), { why: 'The guide said goodbye.', by: 'stage' });
});

test('its time ends the host\'s phase too', () => {
  const { stop, pass, ended } = played(tour, { params });
  stop();
  pass(0);
  pass(120);
  assert.deepEqual(ended(), { why: 'The time was up after 2 min.', by: 'time' });
});

test('a phase can be a trait: called, it is a phase of its name, or of the kind the stage gives it; the stage has it among its traits once', () => {
  assert.ok(tour.traits.some(one => one.kind === 'phase' && one.name === 'talk' && one.about === 'A guide talks with everyone.'));
  assert.deepEqual([talk().kind, talk({ kind: 'again' }).kind, talk().trait === talk({ kind: 'again' }).trait], ['talk', 'again', true]);
});

const stood = (at: NonNullable<HostOf['at']>, then: PhaseOf[] = []) => defineStage({
  title: 'Tour', about: 'A floor.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: SETTINGS,
  roles: { jackling: { title: 'Jackling', least: 2, most: 3, brief: 'You are here.' } }, tellsNames: true,
  things: [floor()], abilities: { sees: 3 },
  sight: trait.sight('sight', 'Who is seen.', () => ({
    located: false,
    view: (stage, me) => stage.bodies().filter(one => one !== me && stage.sees(me, one.cell)).map(one => `${stage.who(me, one)} is at ${stage.said(me, one.cell)}.`).join(' '),
    news: () => undefined,
  }))(),
  phases: () => {
    const { host, ...rest } = talk();
    return [{ kind: 'walk', most: 60, verbs: [wait()] }, { ...rest, ends: allDid(answer()), host: { ...host!, at, faces: [0, 0] } }, ...then];
  },
  on: { appears(stage) { for (let x = 0; x < 4; x++) stage.place('floor', [x, 0, -1]); stage.jacklings.forEach((one, at) => one.enter([at, 0])); } },
});

test('a host with a place stands there from when its phase begins, or at the nearest free place, for all to see by its name; it is none of the jacklings', async () => {
  const { rest, stop, pass, lines, things, present } = played(stood([1, 0]), { params });
  stop();
  pass(0);
  const entered = lines.find(line => line.type === 'enter' && line.thing.what === 'host');
  assert.deepEqual(entered?.type === 'enter' && entered.thing, { what: 'host', id: 3, name: 'Guide', setting: 'guide', at: [2, 0, 0], turn: 270 });
  rest(1);
  pass(0);
  assert.ok(lines.some(line => line.type === 'told' && line.who === 1 && line.text.includes('Guide is at (2 east).')));
  assert.deepEqual([present().map(one => one.id), jacklingsOf(lines).map(one => one.id), figuresOf(lines).map(one => one.id)], [[1, 2], [1, 2], [1, 2, 3]]);
  assert.ok(things().has('host 3'));
});

test('nothing waits for a host: its phase is over once all jacklings did what it asks', async () => {
  const { act, stop, pass, ended } = played(stood([2, 0]), { params });
  stop();
  pass(0);
  for (const who of [1, 2]) await act(who, 'answer', { text: 'Yes.' });
  pass(0);
  assert.equal(ended()?.by, 'stage');
});

test('a host goes with its phase, and stands where a later phase of it says', () => {
  const { stop, pass, lines } = played(stood(stage => [stage.jacklings.length, 0], [{ kind: 'pause', most: 60, verbs: [wait()] }, { ...talk({ kind: 'again' }), host: { ...talk().host!, at: [3, 0] } }]), { params });
  const host = () => lines.flatMap(line => ((line.type === 'enter' || line.type === 'exit') && line.thing.what === 'host' ? [[line.type, line.thing.id, ...line.type === 'enter' ? [line.thing.at, line.thing.name] : []]] : []));
  stop();
  pass(0);
  assert.deepEqual(host(), [['enter', 3, [2, 0, 0], 'Guide']]);
  stop();
  pass(0);
  assert.deepEqual(host().at(-1), ['exit', 3]);
  stop();
  pass(0);
  assert.deepEqual(host().at(-1), ['enter', 3, [3, 0, 0], 'Guide']);
});
