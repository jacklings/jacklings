// A verb whose code waits: what follows once it is through is of its act.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import { BLOCK, defineStage, trait, type Handle } from '../src/index.ts';

test('a verb whose code waits: what it acted on hears of it once it is through, as a line of its act', async () => {
  let bell: Handle | undefined;
  const pull = trait.verb('pull', 'Pull the rope.', () => ({
    does: async () => {
      await Promise.resolve();
      return { told: 'You pull.', on: [bell!] };
    },
  }));
  const definition = defineStage({
    title: 'Belfry', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 1, brief: 'You are in a belfry.' } },
    phases: () => [{ kind: 'play', most: 60, verbs: [pull()] }],
    things: [
      trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }))(),
      trait.thing('bell', 'A bell.', () => ({ what: BLOCK, fixed: true, falls: false, on: { pull: (_, { thing }) => (thing.set({ rung: true }), { told: 'It rings.' }) } }))(),
    ],
    on: {
      appears(stage) {
        stage.place('floor', [0, 0, -1]);
        bell = stage.place('bell', [2, 0, 0]);
        stage.jacklings[0]!.enter([0, 0]);
      },
    },
  });
  const { act, lines } = played(definition);
  assert.equal(await act(1, 'pull'), 'You pull. It rings.');
  const pulled = lines.findIndex(line => line.type === 'act' && line.tool === 'pull');
  const rung = lines.find(line => line.type === 'change' && line.now.rung === true);
  assert.equal(rung?.type === 'change' && rung.of, pulled);
});
