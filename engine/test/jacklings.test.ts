// The scene's jacklings: one member each, who it is as fixed when it first entered. The record only says that it entered, and what it was told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jacklingLook } from '@jacklings/scene';
import { NAMES } from '@jacklings/host';
import { heldTime, Scene, type SceneOptions } from '../src/index.ts';
import pond from './pond/stage.ts';

const frogs = (models: string[], settings: Record<string, unknown> = {}) => ({ settings: { minutes: 0, ...settings }, cast: models.map(model => ({ role: 'frog', model, prompt: '', count: 1 })), saving: 'medium' as const, minutes: 60 });
const scene = (more: SceneOptions = {}) => new Scene(pond, { time: heldTime(), seed: 3, params: frogs(['']), ...more });

test('a jackling that enters joins the jacklings of its scene: its role, model and look', () => {
  const time = heldTime(), played = scene({ time, params: frogs(['all/same', 'one/own']) });
  played.start();
  time.pass(0);
  const [first, second] = played.jacklings;
  assert.equal(played.jacklings.length, 2);
  assert.deepEqual(first, { number: 1, name: first!.name, actor: 0, role: 'frog', model: 'all/same', look: first!.look });
  assert.deepEqual(second, { number: 2, name: second!.name, actor: 1, role: 'frog', model: 'one/own', look: second!.look });
  assert.ok(first!.name && second!.name && first!.name !== second!.name, 'each has a name of its own, drawn for it');
  assert.deepEqual(first!.look, jacklingLook(first!.name), 'its look is drawn by its name');
  const briefed = played.stage.briefing(1).knows;
  const sensed = (who: number) => `You are frog ${who}, at ${who}. The lily is at 7.`;
  assert.deepEqual(played.lines.filter(line => line.type === 'told').map(line => line.text), [briefed, 'Live.', briefed, 'Live.', sensed(1), sensed(2)],
    'each is briefed and told what the stage says first, word for word, as it enters; what it senses as its mind wakes');
});

test('the jacklings of a scene are told apart by their colours', () => {
  const played = scene({ params: frogs(Array(6).fill('')) });
  played.start();
  assert.equal(new Set(played.jacklings.map(member => member.look.colour)).size, 6);
});

test('one that comes back is among the jacklings already; one that follows joins them, and whoever keeps the scene hears of it', async () => {
  for (const comesBack of [true, false]) {
    const time = heldTime(), played = scene({ time, params: frogs([''], { comesBack, followed: true }) });
    let grown = 0;
    played.listeners.push({ changed: what => { if (what === 'jacklings') grown++; } });
    played.start();
    const before = structuredClone(played.jacklings);
    await played.act(1, 'drown', {});
    time.pass(0);
    if (comesBack) assert.deepEqual([played.jacklings, grown], [before, 2], 'it came back: nobody new');
    else assert.deepEqual([played.jacklings.map(member => member.number), grown], [[1, 2], 3], 'a new one followed it');
  }
});

test('the names to draw are one list of distinct names of one or two syllables', () => {
  assert.ok(NAMES.length >= 150);
  assert.equal(new Set(NAMES).size, NAMES.length);
  for (const name of NAMES) assert.match(name, /^[A-Z][a-z]{1,8}$/);
});
