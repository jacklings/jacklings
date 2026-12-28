// The SDK's own traits, which a stage has without a JackPack: how a jackling deals with the scene on any stage,
// waiting for something to happen, answering what it is asked where all hear it, leaving for good.
// Built into a stage, the traits this module exports are told as of @jacklings/stage.

import { ANSWER } from '@jacklings/record';
import type { Jackling } from './sdk.ts';
import { trait } from './trait.ts';

export const wait = trait.verb('wait', 'Wait until something happens around you.', () => ({
  look: { icon: 'hourglass' },
  does: () => ({ told: 'You wait.', rests: true }),
}));

export const answer = trait.verb(ANSWER, 'Answer what you are asked, in your own words: whoever asked hears it, and everyone else here.', () => ({
  look: { icon: 'mic', words: 'text' },
  args: { text: { type: 'text' } },
  does(stage, me, { text }) {
    for (const other of stage.present()) if (other !== me) stage.tell(other, `${stage.who(other, me)} answers: "${text}"`);
    stage.tellHost(`${(me as Jackling).name} answers: "${text}"`);
    return { told: 'Your answer is heard.' };
  },
}));

export const leave = trait.verb('leave', 'Leave this world for good.', () => ({
  look: { icon: 'door-open' },
  does(_stage, me) {
    me.leave('It left the stage.');
    return { told: 'You have left.' };
  },
}));
