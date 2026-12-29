// The player's sounds: which are heard at a second of the clock, and what the audio is told as it runs, stops or is put elsewhere.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { setImmediate as soon } from 'node:timers/promises';
import { EMPTY_STAGE } from '@jacklings/scene';
import { COMES, LEAVES } from '../src/motion.ts';
import { cuesOf, Opening, OPENS, picturesOf } from '../src/opener.ts';
import { Sound } from '../src/sound.ts';
import { Cues, heardAt, SOUNDS, type Cue } from '../src/sounds.ts';

const bundle = { stage: { ...EMPTY_STAGE, card: { title: 'Orchard', about: '', teaser: 'Hungry AIs on an island. Who shares?' } } };
const near = (is: number, of: number) => assert.ok(Math.abs(is - of) < 1e-9, `${is}, not ${of}`);

test('each picture of the opener has a whoosh that is loudest as its words are there, and is over before the next one is', () => {
  const pictures = picturesOf(bundle, { name: 'Mia' }), cues = cuesOf(pictures);
  assert.equal(cues.length, pictures.length);
  assert.equal(cues[0]!.at, OPENS, 'the first is heard whole');
  let comes = 0;
  for (const [index, cue] of cues.entries()) {
    near(cue.at + SOUNDS.whoosh.lands - cue.from, comes + COMES);
    if (index) assert.ok(cue.at >= comes - LEAVES, 'it swells while the picture before leaves');
    comes += pictures[index]!.seconds;
    assert.ok(cue.at + cue.seconds <= (cues[index + 1]?.at ?? comes) + 1e-9);
    assert.ok(cue.fades < cue.seconds && cue.from + cue.seconds <= SOUNDS.whoosh.seconds);
  }
  assert.ok(cues.at(-1)!.seconds > cues[0]!.seconds, 'the last one rings out');
});

const CUES: Cue[] = [1, 3].map(at => ({ sound: 'whoosh', at, from: 0.25, seconds: 1.5, fades: 0.5, level: 0.5 }));

test('what is heard follows from the time alone: what is past is not heard, only the rest of what is under way', () => {
  const at = (time: number) => heardAt(CUES, time).map(({ cue, into }) => [CUES.indexOf(cue), into]);
  assert.deepEqual([0, 1, 2, 2.5, 2.9, 3.5, 4.5, 9].map(at), [[], [[0, 0]], [[0, 1]], [], [], [[1, 0.5]], [], []]);
  assert.deepEqual(heardAt(CUES, 0.75, 0.5), [{ cue: CUES[0], wait: 0.25, into: 0 }]);
});

/** An audio that only notes what it is told. */
function audio() {
  const started: number[][] = [], stopped: number[] = [];
  const context = {
    currentTime: 10,
    decodeAudioData: () => Promise.resolve({}),
    createGain: () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }, connect: () => {} }),
    createBufferSource: () => ({ context, connect: (to: unknown) => to, start: (...told: number[]) => started.push(told), stop: (when: number) => stopped.push(when) }),
  };
  return { context, out: { context } as unknown as AudioNode, started, stopped };
}

/** Cues whose file is there already. */
async function ready(out: AudioNode): Promise<Cues> {
  globalThis.fetch = () => Promise.resolve(new Response(new Uint8Array(1)));
  const cues = new Cues();
  cues.follow(CUES, 1, out);
  await soon();
  (out.context as { currentTime: number }).currentTime += 1;
  return cues;
}

test('played on, each cue is given to the audio once; put elsewhere or stopped, it falls silent', async () => {
  const { context, out, started, stopped } = audio(), cues = await ready(out);
  assert.equal(started.length, 0, 'silent until its file is there');
  const run = (from: number, to: number) => { for (let time = from; time < to; time += 0.05, context.currentTime += 0.05) cues.follow(CUES, time, out); };
  run(0, 4.6);
  assert.deepEqual([started.length, stopped.length], [2, 0]);
  near(started[0]![0]!, 12);
  near(started[1]![0]!, 14);
  assert.deepEqual(started[0]!.slice(1), [0.25, 1.5]);

  run(3.5, 3.7);
  assert.equal(started.length, 3, 'the rest of the one under way');
  near(started[2]![1]!, 0.75);
  run(9, 9.5);
  assert.equal(started.length, 3, 'nothing that is past');
  run(1, 1.2);
  const before = stopped.length;
  cues.stop();
  assert.deepEqual([started.length, stopped.length], [4, before + 1]);
  near(stopped.at(-1)!, context.currentTime + 0.05);
});

test('while the audio does not run, nothing is given to it', async () => {
  const { context, out, started } = audio(), cues = await ready(out);
  cues.follow(CUES, 1, out);
  const given = started.length;
  for (let time = 1; time < 3; time += 0.2) cues.follow(CUES, time, out);
  assert.equal(started.length, given);
  context.currentTime += 0.01;
  cues.follow(CUES, 3.2, out);
  assert.equal(started.length, given + 1);
});

test('a skipped opener has no sound left, and one that plays again has all of it', () => {
  const opening = new Opening();
  opening.put(true);
  assert.deepEqual(opening.cues, []);
  opening.play(bundle);
  opening.tick(2);
  assert.deepEqual([opening.cues.length, opening.time], [4, OPENS + 2]);
  opening.skip();
  assert.deepEqual(opening.cues, []);
  opening.put(true);
  opening.play(bundle);
  assert.deepEqual([opening.cues.length, opening.time], [4, OPENS]);
});

test('the sound asks for the page\'s audio when there is first something to hear, says when the browser holds it back, and is not asked while it is off', t => {
  let made = 0, state = 'suspended', now = 0;
  const { context } = audio();
  Object.assign(globalThis, { AudioContext: function () { made++; return { ...context, destination: { context }, get state() { return state; }, resume: () => Promise.resolve(), close: () => Promise.resolve() }; } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'AudioContext'); });
  t.mock.method(performance, 'now', () => now);
  const sound = new Sound(false);
  sound.play(true);
  sound.follow(CUES, 0);
  assert.equal(made, 0, 'off');
  sound.on = true;
  sound.follow([], 0);
  assert.equal(made, 0, 'nothing to hear');
  sound.follow(CUES, 0);
  assert.deepEqual([made, sound.heldBack], [1, false]);
  now = 1000;
  assert.equal(sound.heldBack, true);
  sound.release();
  state = 'running';
  sound.follow(CUES, 1);
  now = 2000;
  assert.deepEqual([made, sound.heldBack], [1, false]);
  sound.close();
});
