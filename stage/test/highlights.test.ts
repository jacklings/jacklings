// What moves a stage's story, as it names it: verbs its phases offer and effects it has, carried in its looks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineStage, trait, type Effect, type Verb } from '../src/index.ts';

const ring = trait.verb('ring', 'Ring.', () => ({ look: { icon: 'bell' }, does: () => ({ told: 'Rung.' }) }));
const hum = trait.verb('hum', 'Hum.', () => ({ does: () => ({ told: 'Hm.' }) }));
const late = trait.verb('late', 'Late.', () => ({ does: () => ({ told: 'Late.' }) }));
const rings = trait.effect('rings', 'The bell shakes.', () => ({ look: { shows: [{ shows: 'shakes', by: 0.1 }] } }));

const belfry = (highlights: (Verb | Effect)[]) => defineStage({
  title: 'Belfry', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: { late: { type: 'switch', title: 'Late', usual: true } },
  effects: [rings()],
  phases: chosen => [{ kind: 'play', most: 60, verbs: [ring(), hum()] }, ...chosen.late ? [{ kind: 'late', most: 60, verbs: [late()] }] : []],
  highlights,
});

test('a stage\'s highlights are in its looks: acts by their verb, effects by their name, and of the verbs only those its phases offer in this scene', () => {
  const stage = belfry([ring(), late(), rings()]);
  assert.deepEqual(stage.looks({ late: true }).highlights, { acts: ['ring', 'late'], effects: ['rings'] });
  assert.deepEqual(stage.looks({ late: false }).highlights, { acts: ['ring'], effects: ['rings'] });
  assert.deepEqual(belfry([]).looks({ late: true }).highlights, { acts: [], effects: [] });
});

test('a highlight is a verb a phase offers or an effect the stage has, by its name', () => {
  assert.deepEqual(belfry([trait.verb('ring', 'Another ring.', () => ({}))()]).looks({ late: true }).highlights.acts, ['ring']);
  assert.throws(() => belfry([trait.verb('rang', 'Rang.', () => ({}))()]), /The highlight "rang" is no verb a phase offers with the usual settings\./);
  assert.throws(() => belfry([trait.effect('rang', 'Rang.', () => ({ look: { shows: [] } }))()]), /The highlight "rang" is no effect of this stage\./);
});
