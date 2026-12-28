// When a phase is over because all went quiet, or all did a verb.

import type { Stage, Verb } from './sdk.ts';
import type { World } from './world.ts';

/** As a phase's `ends`: over once every jackling in the world is quiet at once, as nobody has anything more to do or say. Nothing tells them so. */
export const quiet = (why = 'All were quiet.') => (stage: Stage): string | undefined => (stage.quiet ? why : undefined);

/** As a phase's `ends`: over once every jackling in the world did the verb in it, and was not refused: a sign in the world, like ringing a bell. */
export const allDid = (did: Verb, why = 'All were done.') => (stage: Stage): string | undefined => {
  const all = stage.present();
  return all.length > 0 && all.every(body => (stage as unknown as World).hasDone(body, did.name)) ? why : undefined;
};
