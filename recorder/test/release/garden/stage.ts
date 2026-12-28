// The stage of the tests' own release: a square of grass to look around and talk on, its play with a rest of its own
// that its rules never begin, followed by an epilogue and a visit: a visitor, an AI the scene is given, talks with them.

import { BLOCK, answer, defineStage, quiet, trait, wait } from '@jacklings/stage';

const look = trait.verb('look', 'Look around.', () => ({ does: () => ({ told: 'Grass all around.' }) }));
const say = trait.verb('say', 'Say something.', () => ({ args: { text: { type: 'text' } }, look: { icon: 'message-circle', words: 'text' }, does: () => ({ told: 'You said it.' }) }));
const grass = trait.thing('grass', 'Grass.', () => ({ what: BLOCK, fixed: true, falls: false, look: { colour: '#5a8f3c' } }));
const SIZES = { small: 2, large: 4 };

export default defineStage({
  title: 'Garden',
  about: 'A square of grass in the sea.', teaser: 'Who eats, who waits?', rules: ['Nothing grows here.'], ends: 'It ends when its time is up.',
  minutes: { usual: 60, least: 1 },
  settings: {
    minutes: { type: 'number', title: 'Minutes', usual: 10, min: 0 },
    size: { type: 'choice', title: 'Size', usual: 'small', options: Object.keys(SIZES) },
    hunger: { type: 'switch', title: 'Hunger', usual: false },
    visitor: { type: 'ai', title: 'Visitor', hint: 'Who comes to talk with them at the end.' },
  },
  phases: ({ minutes }) => [
    { kind: 'play', most: minutes * 60, verbs: [look(), say(), wait()], opening: 'You stand on grass.', phases: [{ kind: 'rest', most: 10, verbs: [wait()], opening: 'Rest a while.' }] },
    { kind: 'epilogue', most: 60, countdown: true, reveals: true, verbs: [look(), say(), wait()], ends: quiet(), opening: 'It is over now. Talk it over.' },
    { kind: 'visit', most: 60, verbs: [answer(), wait()], host: {
      setting: 'visitor', knows: 'You visit a garden.', brief: stage => `In the garden: ${stage.jacklings.map(one => one.name).join(', ')}.`,
      tools: { leave: { about: 'Leave the garden.', args: {}, does: stage => (stage.end('visit', 'The visitor left.'), { told: 'You leave.' }) } },
    } },
  ],
  things: [grass()],
  on: {
    appears(stage) {
      const half = SIZES[stage.chosen.size as keyof typeof SIZES];
      for (let x = -half; x <= half; x++) for (let y = -half; y <= half; y++) stage.place('grass', [x, y, -1]);
      for (const one of stage.jacklings) one.enter([0, 0]);
    },
  },
});
