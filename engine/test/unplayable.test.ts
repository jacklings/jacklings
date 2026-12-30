// An AI whose program reports an error ends the scene in its own words, and so does one that only writes the same from the start; one that plays, however slowly, never does.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { aisOf, heldTime, populate, Scene, type MindKind, type Waking } from '../src/index.ts';
import { claude } from '../src/minds/claude.ts';
import { codex } from '../src/minds/codex.ts';
import { pi } from '../src/minds/pi.ts';
import { programsIn } from '../src/programs.ts';
import pond, { frogs } from './pond/stage.ts';

/** A pond with one frog, played by an AI that does each turn what `turn` says, the turns counted from 1. */
function played(turn: (waking: Waking, number: number, scene: Scene) => void) {
  const time = heldTime();
  let turns = 0;
  const kind: MindKind = { title: 'Fake', about: '', site: '', noOwnTools: { how: '', shown: '' }, setup: async () => ({ there: true }), providers: async () => [],
    wake(waking) {
      const next = () => time.after(1, () => turn(waking, ++turns, scene));
      next();
      return { tell: next, end: () => {} };
    } };
  const scene: Scene = new Scene(pond, { time, seed: 3, params: frogs(1, { minutes: 0 }, 'fake/x') });
  populate(scene, aisOf({ fake: kind }, { programs: { install: () => assert.fail('installed') } }), () => 'http://nowhere/1');
  scene.start();
  return { scene, time, turns: () => turns, name: scene.jacklings[0]!.name };
}

const says = (waking: Waking, text: string) => { waking.writes(text); waking.stopped(); };

test('an AI that only writes the same error, whatever counts down in it, ends the scene with its fourth turn', async () => {
  const { scene, time, turns, name } = played((waking, number) => says(waking, `⚠ Quota reached. Resets in ${147 - number}h${number}m.`));
  await time.catchUp(300);
  assert.deepEqual(scene.ended, { why: `${name} (Fake) could not play. It answered: “Quota reached. Resets in 143h4m.”`, by: 'unplayable' });
  assert.equal(turns(), 4);
  assert.ok(scene.lines.at(-1)!.t < 60, 'within the first minute');
});

test('an AI whose program reports an error ends the scene at once', async () => {
  const { scene, time, turns, name } = played(waking => { waking.failed('noise'); waking.broke?.('No credit left.'); waking.stopped(); });
  await time.catchUp(300);
  assert.deepEqual([scene.ended, turns()], [{ why: `${name} (Fake) could not play. Its error: “No credit left.”`, by: 'unplayable' }, 1]);
});

test('an AI that thinks long, writes without a tool, or ends its turns silently is never stopped', async () => {
  for (const turn of [
    () => {},
    (waking: Waking) => waking.stopped(),
    (waking: Waking) => { waking.thinks('Not yet.'); says(waking, 'I wait.'); },
    (waking: Waking, number: number) => says(waking, `I wait${'.'.repeat(number)}`),
    (waking: Waking, number: number) => says(waking, number % 4 ? 'I wait.' : 'I still wait.'),
    (waking: Waking) => waking.failed('A warning.'),
  ]) {
    const { scene, time } = played(turn);
    await time.catchUp(600);
    assert.equal(scene.ended, null, String(turn));
  }
});

test('after its first act, an error its program reports ends the scene still; the same text again does not', async () => {
  const later = (then: (waking: Waking) => void) => played((waking, number, scene) => {
    if (number > 1) return then(waking);
    void scene.act(1, 'look', {}).then(() => waking.stopped());
  });
  const reported = later(waking => { waking.broke?.('No credit left.'); waking.stopped(); }), written = later(waking => says(waking, 'I wait.'));
  await reported.time.catchUp(600);
  await written.time.catchUp(600);
  assert.deepEqual([reported.scene.ended?.by, reported.turns()], ['unplayable', 2]);
  assert.equal(written.scene.ended, null);
});

/** What the adapter of a program says broke, the program being this script. */
async function broken(name: string, kind: (programs: ReturnType<typeof programsIn>) => MindKind, script: string): Promise<string> {
  const folder = mkdtempSync(join(tmpdir(), 'unplayable-')), bin = join(folder, 'tools', 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, name), `#!${process.execPath}\nconst say = message => console.log(JSON.stringify(message));\nconst each = heard => require('node:readline').createInterface({ input: process.stdin }).on('line', line => heard(JSON.parse(line)));\n${script}\n`, { mode: 0o755 });
  let end = () => {};
  const why = await new Promise<string>(broke => {
    end = kind(programsIn(folder)).wake({ model: '', knows: '', brief: 'Live.', folder, thinks() {}, writes() {}, stopped() {}, transcript() {}, failed() {}, broke }).end;
  });
  end();
  return why;
}

test('each program\'s own error is heard: how it ended, or an error in place of an answer', { skip: process.platform === 'win32' && 'a script' }, async () => {
  assert.equal(await broken('claude', claude, `console.error('\\x1b[31mInvalid API key\\x1b[0m'); process.exitCode = 1;`), 'Invalid API key');
  assert.equal(await broken('claude', claude, 'process.exitCode = 3;'), 'Its program ended with code 3.');
  assert.equal(await broken('claude', claude, `each(() => say({ type: 'result', subtype: 'success', is_error: true, result: 'Limit reached' }));`), 'Limit reached');
  assert.equal(await broken('codex', codex, `each(({ id, method }) => id && say(method === 'thread/start' ? { id, error: { code: 1, message: 'No such model' } } : { id, result: {} }));`), 'No such model');
  assert.equal(await broken('codex', codex, `each(({ id, method }) => {
    if (id) say({ id, result: method === 'thread/start' ? { thread: { id: 't' } } : {} });
    if (method === 'turn/start') say({ method: 'turn/completed', params: { turn: { status: 'failed', error: { message: 'Usage limit' } } } });
  });`), 'Usage limit');
  assert.equal(await broken('pi', pi, `each(() => { say({ type: 'message_end', message: { role: 'assistant', content: [], errorMessage: '402 No credit' } }); say({ type: 'agent_settled' }); });`), '402 No credit');
});
