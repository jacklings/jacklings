// What the stage shows at a moment is what the record has there, however playback came to it: played through, sought, cut to by a film.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Object3D } from 'three';
import { NO_LOOKS, type Looks } from '@jacklings/looks';
import { STAGE, sectioned, type Line, type Position } from '@jacklings/record';
import { EMPTY_STAGE, FORMAT, jacklingLook, type Bundle, type Film } from '@jacklings/scene';
import { element, frame } from './page.ts';

const { Player } = await import('../src/player.ts');

const DROPS = 20;
const looks: Looks = {
  ...NO_LOOKS, stage: { weather: 'weather' }, blocks: { grass: { colour: '#3a3' } }, acts: { hop: { moves: 'jump' } },
  effects: { rain: { shows: [{ shows: 'falls', colour: '#9fb8d8', many: DROPS, speed: 14 }] }, cry: { shows: [{ shows: 'rises' }] } },
};
const RAIN = 20, LASTS = 30, WALK = 60, CRY = 70, HOP = 80, POURS = 85, CLEARS = 95, END = 100;
const me = { what: 'jackling', id: 1 } as const;
const waits = (t: number): Line => ({ t, type: 'act', who: 1, tool: 'wait', args: {} });
const record: Line[] = [
  { t: 0, type: 'start', stage: 'local/field', settings: {}, cast: [], saving: 'medium', minutes: 2, seed: 0, began: 0, things: [],
    blocks: sectioned([0, 8].map(x => ({ what: 'block', kind: 'grass', at: [x, 0, -1] }))), phases: [{ kind: 'play' }] },
  { t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } },
  { t: 1, type: 'enter', thing: { ...me, status: 'alive', at: [0, 0, 0] } },
  waits(10),
  { t: RAIN, type: 'effect', what: 'rain', over: LASTS },
  waits(30), waits(40),
  { t: WALK, type: 'change', thing: me, now: { at: [8, 0, 0] }, over: 8, path: Array.from({ length: 9 }, (_, x): Position => [x, 0, 0]) },
  { t: CRY, type: 'effect', what: 'cry', at: [0, 0, 0], text: 'Oh!' },
  { t: HOP, type: 'act', who: 1, tool: 'hop', args: {} },
  { t: HOP, type: 'change', thing: me, now: { hopped: true }, of: 9 },
  { t: POURS, type: 'change', thing: STAGE, now: { weather: 'rain' } },
  { t: 90, type: 'effect', what: 'rain' },
  { t: CLEARS, type: 'change', thing: STAGE, now: { weather: null } },
  waits(END),
];

const scene = (film?: Film): Bundle => ({
  format: FORMAT, about: { id: 'field', state: 'done' }, record, looks, stage: EMPTY_STAGE, usage: {},
  jacklings: [{ number: 1, name: 'Ada', actor: 0, role: '', model: '', look: jacklingLook('Ada') }],
  layers: film ? [{ lens: 'local/cut', title: 'Cut', build: '1', of: '', made: { at: 1 }, shows: { film } }] : [],
} as unknown as Bundle);

/** What is drawn now: how high the first drop and the words are, how far east the jackling is, how many seconds into its hop. */
function drawn(player: InstanceType<typeof Player>) {
  const theatre = player['theatre'], effects = theatre['effects'].object.children, figure = [...theatre['figures'].all.values()][0];
  const hop = figure?.jack?.move;
  return {
    rain: effects.find(one => one.children.length === DROPS)?.children[0]!.position.y,
    words: effects.find(one => 'isCSS2DObject' in one)?.position.y,
    at: figure?.group.position.x, hop: hop ? (theatre['clock'] - hop.since) / 1000 : undefined,
  };
}

/** How many effects have drops in the air. */
const raining = (player: InstanceType<typeof Player>) => player['theatre']['effects'].object.children.filter(one => one.children.length === DROPS).length;

function sought(t: number, from: number) {
  const player = new Player(element());
  player.load(scene(), { moment: from });
  player.seek(t);
  for (let i = 0; i < 200 && player['now'] !== t; i++) player['tick'](0.05);
  assert.equal(player['now'], t);
  const shows = drawn(player);
  player.close();
  return shows;
}

const near = (is: number | undefined, wanted: number) => assert.ok(is !== undefined && Math.abs(is - wanted) < 0.05, `${is} is not ${wanted}`);

test('an effect that goes on is there wherever one jumps into it, from before and from after, and only there', () => {
  for (const from of [0, 25, END]) {
    for (const t of [RAIN - 1, RAIN + LASTS + 1]) assert.equal(sought(t, from).rain, undefined, `at ${t}, from ${from}`);
    for (const t of [RAIN + 1, 35, RAIN + LASTS - 1]) assert.notEqual(sought(t, from).rain, undefined, `at ${t}, from ${from}`);
  }
});

test('the weather a stage has by its fact falls for as long as the fact says so, once, though an effect of it goes on too', () => {
  const player = new Player(element());
  player.load(scene(), { moment: END });
  const at = (t: number) => { player.seek(t); while (player['now'] !== t) player['tick'](0.05); return raining(player); };
  assert.deepEqual([POURS - 1, POURS + 1, 91, 94, CLEARS + 1, POURS + 1].map(at), [0, 1, 1, 1, 0, 1]);
  player.close();
});

test('it is as far on as it would have come by then', () => {
  near(sought(CRY + 1.25, END).words! - sought(CRY, END).words!, 0.5);
  assert.equal(sought(CRY + 2.6, END).words, undefined);
});

test('one on its way is as far along it as the record has it, back at it, and an act as far on', () => {
  near(sought(WALK + 4, END).at, 4.5);
  near(sought(WALK + 9, END).at, 8.5);
  near(sought(HOP + 0.2, END).hop, 0.2);
});

test('loaded in the middle of it and paused for longer than it lasts, the rain falls on', () => {
  const player = new Player(element());
  player.load(scene(), { moment: 30 });
  const first = drawn(player).rain, theatre = player['theatre'];
  assert.notEqual(first, undefined);
  theatre['effects'].at(theatre['clock'] + LASTS * 2000 + 100);
  assert.notEqual(drawn(player).rain, undefined);
  assert.notEqual(drawn(player).rain, first);
  player.close();
});

test('played through, the rain begins and ends with its lines', () => {
  const player = new Player(element());
  player.load(scene(), { moment: 5, play: true });
  const rains = (until: number) => { while (player.at < until) player['tick'](0.1); return drawn(player).rain !== undefined; };
  assert.deepEqual([RAIN - 1, RAIN + 1, RAIN + LASTS - 1, RAIN + LASTS + 1].map(rains), [false, true, true, false]);
  player.close();
});

test('a film that cuts past the moment the rain began is filmed in the rain, and so is its poster', () => {
  const player = new Player(element());
  player.load(scene({ shots: [{ shot: 'take', from: 2, to: 3, seconds: 3 }, { shot: 'take', from: 5, to: 6, seconds: 3, cover: true }, { shot: 'take', from: 9, to: 11, seconds: 3 }] }), { play: true });
  player['skipOpener']();
  const seen: boolean[] = [];
  for (let i = 0; i < 88; i++) {
    player['tick'](0.1);
    seen[player['shot']] = drawn(player).rain !== undefined;
  }
  assert.deepEqual(seen, [false, true, false]);
  player.poster();
  assert.notEqual(drawn(player).rain, undefined);
  player.close();
});

test('a host that comes while its scene is watched live is drawn as a jackling, in its own look', () => {
  const player = new Player(element()), { about, jacklings, ...rest } = scene(), live = { ...about, state: 'recording' } as const;
  player.load({ ...rest, about: live, jacklings, record: record.slice(0, 4) });
  player.grow(live, [{ t: 11, type: 'enter', thing: { what: 'host', id: 2, name: 'Interviewer', setting: 'interviewer', at: [4, 0, 0] } }],
    [...jacklings, { number: 2, name: 'Interviewer', setting: 'interviewer', model: '', look: jacklingLook('Interviewer') }]);
  for (let i = 0; i < 400 && player['theatre']['figures'].all.size < 2; i++) player['tick'](0.05);
  const host = [...player['theatre']['figures'].all.values()].find(figure => figure.number === 2);
  assert.ok(host?.jack, 'a jackling\'s figure, not a plain creature');
  player.close();
});

test('its page plays and pauses it, and is told each time once', () => {
  const said: string[] = [], player = new Player(element(), { onPlay: () => said.push('plays'), onStop: () => said.push('stops') });
  player.load(scene(), { play: true });
  frame();
  player.pause();
  player.pause();
  player.play();
  player.play();
  player.close();
  assert.deepEqual(said, ['plays', 'stops', 'plays', 'stops']);
});

test('a film holds the camera: it is not offered and no hand moves it, nor carries its own view in; the whole scene gives it back', () => {
  const player = new Player(element()), camera = player['theatre'].camera, { controls } = camera;
  player.load(scene({ shots: [{ shot: 'take', from: 2, to: 11, seconds: 6 }] }));
  const bits = player['bits'], step = () => player['theatre']['frame']();
  const offered = () => [!bits.camera.hidden, !bits.camera.disabled, controls.enabled, !player['legend']['shown']!.held];
  assert.deepEqual(offered(), [false, false, false, false]);
  step();
  const filmed = camera.camera.position.clone();

  player.raw = true;
  assert.deepEqual(offered(), [true, true, true, true]);
  player['pick']('1');
  player['direct'](false);
  controls.dispatchEvent({ type: 'start' });
  camera.camera.position.set(50, 60, 70);
  player.raw = false;
  controls.dispatchEvent({ type: 'end' });
  assert.deepEqual([offered(), player['following'], camera.following, player['directing'], camera.dragging], [[false, false, false, false], null, null, true, false]);
  step();
  assert.ok(camera.camera.position.distanceTo(filmed) < 0.01, 'filmed as before the hand was on it');

  player.seek(30);
  assert.deepEqual(offered(), [true, true, true, true], 'a moment sought in the record leaves the film');
  player.close();
});

test('a film shows its stage only: a note on it is neither lit nor opened, and one that is open closes; in the whole scene it opens', () => {
  const player = new Player(element()), theatre = player['theatre'], notes = player['notes'];
  player.load(scene({ shots: [{ shot: 'take', from: 2, to: 11, seconds: 6 }] }));
  const note = new Object3D();
  note.userData.note = 'Come at dawn.';
  theatre['pointedAt'] = () => ({ note });
  const over = { clientX: 5, clientY: 5 } as PointerEvent;
  const answers = () => {
    theatre['pointer'] = over;
    theatre['hover']();
    theatre['pick'](over);
    return [theatre['lit']?.object === note, theatre['labels'].domElement.style.cursor === 'pointer', notes.readingOne];
  };
  assert.deepEqual(answers(), [false, false, false]);
  player.raw = true;
  assert.deepEqual(answers(), [true, true, true]);
  player.raw = false;
  assert.equal(notes.readingOne, false);
  assert.deepEqual(answers(), [false, false, false]);
  player.close();
});

test('what falls waits for room among many effects, and is there as soon as they are over', () => {
  const player = new Player(element());
  player.load(scene(), { moment: RAIN - 1 });
  const theatre = player['theatre'], effects = theatre['effects'];
  for (let i = 0; i < 40; i++) effects.add({ object: new Object3D(), since: theatre['clock'], lasts: 1, at: () => {} }, theatre['clock']);
  theatre['goesOn'] = new Set(['rain']);
  theatre['fall']();
  assert.equal(raining(player), 0);
  effects.at(theatre['clock'] + 1500);
  theatre['frame']();
  assert.equal(raining(player), 1);
  player.close();
});

const filmOf = (at: number, lens = 'local/cut') => ({ ...scene({ shots: [{ shot: 'take', from: 2, to: 11, seconds: 6 }] }).layers[0]!, lens, made: { at } });
const offers = (player: InstanceType<typeof Player>) => !player['bits'].ready.hidden;

test('a film that comes while the record is watched is offered, and the player stays; taken, it plays from its start', () => {
  for (const play of [true, false]) {
    const player = new Player(element());
    player.load(scene(), { moment: 30, play });
    player.update({ layers: [filmOf(1)] });
    assert.deepEqual([player.at, player.film, player['playing'], offers(player)], [30, null, play, true]);
    player.update({ layers: [filmOf(1), { ...filmOf(2, 'local/other'), shows: {} }] });
    assert.deepEqual([player.at, offers(player)], [30, true], 'what another lens makes changes nothing of it');
    player['watchReady']();
    assert.deepEqual([player.film?.lens, player['inFilm'](), player['screen'], player['playing'], offers(player)], ['local/cut', true, 0, true, false]);
    player.close();
  }
});

test('a film that comes while the player waits at the beginning is there at once', () => {
  const player = new Player(element());
  player.load(scene());
  player.update({ layers: [filmOf(1)] });
  assert.deepEqual([player['inFilm'](), player['playing'], offers(player)], [true, false, false]);
  player.close();
});

test('a film cut again while it is watched plays on as it was until the new one is taken', () => {
  const player = new Player(element());
  player.load({ ...scene(), layers: [filmOf(1)] }, { play: true });
  player['go'](3);
  player.update({ layers: [filmOf(2)] });
  player.update({ layers: [filmOf(2), { ...filmOf(3, 'local/other'), shows: {} }] });
  assert.deepEqual([player.film?.made.at, player['screen'], offers(player)], [1, 3, true]);
  player['watchReady']();
  assert.deepEqual([player.film?.made.at, player['screen'], offers(player)], [2, 0, false]);
  player.update({ layers: [] });
  assert.deepEqual([player.film, offers(player)], [null, false], 'a film taken away is gone');
  player.close();
});
