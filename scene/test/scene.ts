// A small scene for the tests: two wake, one thinks and shouts, the other says hello, one waits; then the game is over and one is interviewed.

import { NO_LOOKS, type Looks } from '@jacklings/looks';
import { STAGE, jackling, type Line } from '@jacklings/record';

export const looks: Looks = { ...NO_LOOKS, acts: { say: { words: 'text' } } };

export const LONG = 'If I build the tower at the corner now, the others will see it and come over to help me.';

export const lines: Line[] = [
  { type: 'start', t: 0, stage: 'meadow', settings: {}, cast: [], saving: 'medium', minutes: 60, phases: [{ kind: 'play', most: 600 }, { kind: 'interview', most: 180, reveals: true }], seed: 7, began: 0, blocks: [], things: [] },
  { t: 0, type: 'change', thing: STAGE, now: { phase: 'play' } },                              // 1
  { t: 1, type: 'enter', thing: { ...jackling(1) } },                              // 2
  { t: 1, type: 'enter', thing: { ...jackling(2) } },                              // 3
  { t: 2, type: 'think', who: 1, text: LONG },                                              // 4
  { t: 3, type: 'act', who: 1, tool: 'say', args: { text: 'Hello!', loudness: 'shout' } },  // 5
  { t: 3, type: 'told', who: 2, text: 'Someone shouts: "Hello!"', of: 5 },                  // 6
  { t: 3, type: 'told', who: 1, text: 'You shout.', of: 5 },                                // 7
  { t: 9, type: 'act', who: 2, tool: 'wait', args: {} },                                    // 8
  { t: 9, type: 'told', who: 2, text: 'You waited.\nLong.', of: 8 },                        // 9
  { t: 30, type: 'change', thing: STAGE, now: { phase: 'interview', why: 'time' } },        // 10
  { t: 31, type: 'told', who: 1, text: 'What did you want?', of: 10 },                  // 11
  { t: 31, type: 'write', who: 1, text: 'I wanted to be heard. Nobody came.', of: 11 },     // 12
];
