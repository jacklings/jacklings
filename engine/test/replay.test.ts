// A scene played again: time and chance come from the scene, so the same start, with its minds doing what the
// record says they did, where and when it says they did it, makes the same record.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restsAt, type Line } from '@jacklings/record';
import { aisOf, Doors, heldTime, populate, Scene, type MindKind, type SceneOptions, type Time } from '../src/index.ts';
import { mcp } from '../src/minds/local.ts';
import pond, { frogs } from './pond/stage.ts';

const later = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

/** A mind that, woken, looks, rolls the die, has the bell ring, peeks at the time and hops; told more, it looks. As a
 * program does, it answers on a later turn of the event loop, never inside what told it, and says so when a turn fails. */
const fake: MindKind = {
  title: 'Fake', about: '', site: '', noOwnTools: { how: '', shown: '' },
  setup: async () => ({ there: true }),
  providers: async () => [{ id: 'fake', title: 'Fake', models: [{ id: 'small', title: 'Small', about: '', usual: true }] }],
  wake(waking) {
    let turns = 0, ended = false;
    const call = (name: string, args: object = {}) => mcp(waking.tools!, 'tools/call', { name, arguments: args });
    const turn = async () => {
      await later(2);
      const first = !turns++;
      waking.thinks(first ? 'First I look around.' : 'Something happened.');
      for (const [name, args] of first ? [['look'], ['roll'], ['ring', { seconds: 1 }], ['peek'], ['hop', { by: 1 }]] as const : [['look']] as const) {
        await call(name, args);
        if (ended) return;
      }
      waking.writes(first ? 'I rang the bell.' : 'I looked.');
      waking.stopped();
    };
    const turned = () => void turn().catch((error: Error) => waking.failed(error.message));
    turned();
    return { tell: turned, end: () => { ended = true; } };
  },
};

const OPTIONS: SceneOptions = { seed: 11, params: frogs(2, { minutes: 1, epilogue: false }, 'fake/small'), began: Date.UTC(2026, 11, 18, 9) };
const ENDED = 'Ended by hand.';

/** The scene with the fake AI as its minds, on this clock (else real time), ended by hand once both bells rang and both
 * frogs rest, or once it ended by itself. A mind's trouble fails it at once. `run`: moves a held clock on while the minds think. */
async function recorded(time?: Time, run?: (done: () => boolean) => Promise<void>): Promise<readonly Line[]> {
  const doors = new Doors();
  await doors.open();
  const scene = new Scene(pond, { ...OPTIONS, ...time && { time } });
  try {
    const troubled = new Promise<never>((_, fail) => populate(scene, aisOf({ fake }, { programs: { install: () => assert.fail('installed') } }), doors.let(scene),
                                                              { trouble: text => fail(new Error(`A mind failed: ${text}`)) }));
    scene.start();
    const done = () => scene.lines.filter(line => line.type === 'effect').length === 2 && [1, 2].every(who => restsAt(scene.lines, scene.lines.length - 1, who));
    await Promise.race([troubled, run ? run(done) : new Promise<void>(resolve => scene.listeners.push({ line: () => { if (done()) resolve(); }, ended: () => resolve() }))]);
    await later(50);
    return scene.lines;
  } finally {
    scene.end(ENDED);
    doors.close();
  }
}

/** The same start on held time, with no minds: where and when the record says a mind did something, once all that
 * came before it happened, it does that again. A mind rests where the record says it does: after what it wrote. */
async function playedAgain(record: readonly Line[]): Promise<readonly Line[]> {
  const time = heldTime(), scene = new Scene(pond, { ...OPTIONS, time });
  scene.start();
  for (const [at, line] of record.entries()) {
    const byMind = line.type === 'act' || line.type === 'think' || line.type === 'write', last = line.type === 'change' && line.now.ended !== undefined;
    if (!byMind && !last) continue;
    await time.catchUp(line.t);
    for (let before = -1; scene.lines.length < at && scene.lines.length !== before;) {
      before = scene.lines.length;
      time.pass(0);
      await new Promise(resolve => setImmediate(resolve));
    }
    if (line.type === 'act') void scene.act(line.who, line.tool, line.args);
    if (line.type === 'think' || line.type === 'write') scene.fromMind(line.who, line.type, line.text);
    if (line.type === 'write') scene.stopped(line.who);
    if (last) scene.end(ENDED);
  }
  await time.catchUp(record.at(-1)!.t);
  return scene.lines;
}

const holdsChanceAndTime = (record: readonly Line[]) => {
  assert.ok(record.some(line => line.type === 'told' && /^You roll \d\.$/.test(line.text)), 'chance');
  assert.ok(record.some(line => line.type === 'told' && /^It is second [\d.]+ of /.test(line.text)), 'the time, as the stage reads it');
  assert.equal(record.filter(line => line.type === 'effect').length, 2, 'what the stage had done after a while');
};

test('a scene recorded on the scene\'s clock, played again from its start with its minds doing what the record says, is the same record, line for line', async () => {
  const time = heldTime();
  const record = await recorded(time, async done => {
    while (!done() && time.now() < 10) {
      await later(15);
      time.pass(0.05);
    }
  });
  holdsChanceAndTime(record);
  assert.deepEqual(await playedAgain(record), record);
});

// On real time the scene's clock runs on while the stage answers an act: the answer is stamped later than the act, the
// stage reads that later time (peek), and what it has done after a while counts from it (the bell). Played again,
// all of it happens at the act's own time.
test('a scene recorded on real time is the same record played again', { skip: 'not so yet: the clock runs while the stage answers an act' }, async () => {
  const record = await recorded();
  holdsChanceAndTime(record);
  assert.deepEqual(await playedAgain(record), record);
});
