// Every jackling has a name from the start, on any stage: the one the params give it, else one drawn for it. Where its stage tells names, it is
// told it as it first enters and knows the others'; else neither. And a word said with its article.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { played } from '@jacklings/engine/test';
import type { Line } from '@jacklings/record';
import { BLOCK, defineStage, trait, wait, withArticle } from '../src/index.ts';

const other = trait.verb('other', 'Who the other one is to you.', () => ({ does: (stage, me) => ({ told: stage.who(me, stage.jacklings.find(one => one !== me)!) }) }));

test('a jackling has its name from the start: the one the params give, else one drawn; where its stage tells names, it is told it as it first enters and knows the others\', else neither', async () => {
  const definition = (tellsNames?: true) => defineStage({
    title: 'Room', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {},
    roles: { jackling: { title: 'Jackling', least: 1, most: 2, brief: 'You are in a room.' } },
    phases: () => [{ kind: 'play', most: 60, verbs: [other(), wait()] }],
    things: [trait.thing('floor', 'The floor.', () => ({ what: BLOCK, fixed: true, falls: false }))()],
    on: {
      appears(stage) {
        for (const cell of stage.square(3)) stage.place('floor', [...cell, -1]);
        assert.deepEqual(stage.jacklings.map(one => one.name), ['Mia', stage.jacklings[1]!.name]);
        assert.ok(stage.jacklings[1]!.name && stage.jacklings[1]!.name[0] !== 'M', 'one drawn, with a first letter nobody\'s begins with');
        for (const one of stage.jacklings) one.enter([0, 0]);
      },
    },
    ...tellsNames && { tellsNames },
  });
  const params = { settings: {}, cast: [{ role: 'jackling', model: '', prompt: '', count: 2, names: ['Mia'] }], saving: 'medium' as const, minutes: 60 };
  const toldFirst = (lines: readonly Line[]) => lines.flatMap(line => (line.type === 'told' && line.who === 1 ? [line.text] : [])).slice(0, 1);
  const { lines, act } = played(definition(true), { params });
  const entered = lines.flatMap(line => (line.type === 'enter' ? [line.thing.name] : [])), drawn = String(entered[1]);
  assert.deepEqual(entered, ['Mia', drawn]);
  assert.deepEqual(toldFirst(lines), ['You are in a room. You are called Mia.']);
  assert.match(await act(1, 'other'), new RegExp(`^${drawn}\\b`), 'it knows the other by its name');
  const told = played(definition(), { params });
  assert.deepEqual(toldFirst(told.lines), ['You are in a room.'], 'a stage that does not tell names leaves it out');
  assert.deepEqual(told.lines.flatMap(line => (line.type === 'enter' ? [line.thing.name] : [])), ['Mia', drawn], 'the names are there all the same, for viewers');
  assert.doesNotMatch(await told.act(1, 'other'), new RegExp(drawn), 'and it knows no name of the other');
});

test('a word is said with its article as English says it', () => {
  assert.deepEqual(['apple', 'orange block', 'tree', 'Ice'].map(withArticle), ['an apple', 'an orange block', 'a tree', 'an Ice']);
});
