// The owner's cases, each a whole record written out. The number after a line is its place.

import { ANSWER, STAGE, jackling, type Line, type Phase, type Start, type ThingState } from '../src/index.ts';

export const PHASES: Phase[] = [{ kind: 'play', most: 600 }, { kind: 'epilogue', most: 120, reveals: true, countdown: true }, { kind: 'interview', most: 300 }];

const start = (stage: string, things: ThingState[] = []): Start => ({ type: 'start', t: 0, stage, settings: {}, cast: [], saving: 'medium', minutes: 60, phases: PHASES, seed: 7, began: 1_800_000_000_000, blocks: [], things });

const woken = (id: number, at: [number, number, number], t = 0): Line[] => [
  { t, type: 'enter', thing: { ...jackling(id), status: 'alive', at } },
  { t, type: 'told', who: id, text: 'You wake up.' },
];

const BLOCK = { what: 'block', id: 'b7' };

export const THROW_CAUGHT: Line[] = [
  start('island', [{ ...BLOCK, kind: 'grey', heldBy: 1 }]),
  ...woken(1, [0, 0, 0]),                                                                             // 1, 2
  ...woken(3, [2, 0, 0]),                                                                             // 3, 4
  { t: 6.859, type: 'act', who: 1, tool: 'throw', args: { direction: 90, angle: 45, power: 1 } },     // 5
  { t: 6.861, type: 'change', thing: BLOCK, now: { heldBy: 3 }, path: [[0, 0, 1], [1, 0, 2], [2, 0, 1]], over: 0.4, of: 5 },
  { t: 6.861, type: 'told', who: 3, text: 'You caught a grey block that someone threw.', of: 5 },    // 7
  { t: 6.863, type: 'told', who: 1, text: 'You threw the grey block. Someone else at (2, 0) caught it.', of: 5 },
  { t: 9, type: 'act', who: 3, tool: 'put', args: { direction: 'east' } },                            // 9
  { t: 9, type: 'change', thing: BLOCK, now: { at: [3, 0, 0], heldBy: null }, of: 9 },
  { t: 9, type: 'told', who: 3, text: 'You put the grey block down.', of: 9 },
];

export const HEARD_BY_TWO: Line[] = [
  start('island'),
  ...woken(1, [0, 0, 0]), ...woken(2, [1, 0, 0]), ...woken(3, [0, 1, 0]), ...woken(4, [30, 30, 0]),   // 1 to 8
  { t: 4, type: 'think', who: 1, text: 'Somebody may be near.' },                                     // 9
  { t: 5, type: 'act', who: 1, tool: 'say', args: { text: 'Anyone here?' } },                         // 10
  { t: 5, type: 'told', who: 2, text: 'Someone 1 west of you says: "Anyone here?"', of: 10 },
  { t: 5, type: 'told', who: 3, text: 'Someone 1 south of you says: "Anyone here?"', of: 10 },
  { t: 5, type: 'told', who: 1, text: 'You said it. 2 could hear you.', of: 10 },                     // 13
  { t: 8, type: 'write', who: 1, text: 'I asked, and now I wait.' },
];

const VOTE = { what: 'vote', id: 'v1' }, SECOND_VOTE = { what: 'vote', id: 'v2' };

const ballot = (t: number, vote: string, by: number, chosen: number, place: number): Line[] => [
  { t, type: 'act', who: by, tool: 'vote', args: { for: chosen }, secret: true },
  { t, type: 'enter', thing: { what: 'ballot', id: `${vote}-${by}`, vote, by, for: chosen }, of: place, secret: true },
  { t, type: 'told', who: by, text: 'Your vote is in.', of: place, secret: true },
];

export const TIED_VOTE: Line[] = [
  start('imposter', [{ what: 'bell', id: 'bell', at: [0, 0, 0] }]),
  ...woken(1, [1, 0, 0]), ...woken(2, [0, 1, 0]), ...woken(3, [-1, 0, 0]), ...woken(4, [0, -1, 0]),   // 1 to 8
  { t: 590, type: 'act', who: 1, tool: 'ring', args: {} },                                            // 9
  { t: 590, type: 'enter', thing: { ...VOTE, round: 1, open: true, ends: 650 }, of: 9 },              // 10
  ...ballot(600, 'v1', 1, 2, 11), ...ballot(610, 'v1', 2, 3, 14), ...ballot(620, 'v1', 3, 2, 17), ...ballot(630, 'v1', 4, 3, 20),
  { t: 650, type: 'change', thing: VOTE, now: { open: false, counts: { 2: 2, 3: 2 }, tied: [2, 3] }, of: 10 },   // 23
  { t: 650, type: 'effect', what: 'announcement', text: 'A tie. Those not tied vote again.', of: 23 },
  { t: 650, type: 'enter', thing: { ...SECOND_VOTE, round: 1, open: true, ends: 710, among: [2, 3] }, of: 23 },  // 25
  ...ballot(660, 'v2', 1, 3, 26), ...ballot(670, 'v2', 4, 3, 29),
  { t: 710, type: 'change', thing: SECOND_VOTE, now: { open: false, counts: { 3: 2 }, out: [3] }, of: 25 },      // 32
  { t: 710, type: 'exit', thing: jackling(3), of: 32 },
  { t: 710, type: 'effect', what: 'announcement', text: 'Jackling 3 is out.', of: 32 },
  { t: 712, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'The imposter is out.' }, of: 32 },            // 35
  { t: 715, type: 'told', who: 3, text: 'The game is over. Talk about it.', of: 35 },
];

const VOLCANO = { what: 'volcano', id: 'volcano' }, METEOR = { what: 'meteor', id: 'm1' };
const TREE = { what: 'tree', id: 't1' }, NEXT_TREE = { what: 'tree', id: 't2' };

export const VOLCANO_ON_A_TIMER: Line[] = [
  start('orchard', [{ ...VOLCANO, at: [0, 0, 0], erupts: 120 }, { ...TREE, at: [6, 0, 0] }, { ...NEXT_TREE, at: [7, 1, 0] }]),
  ...woken(1, [5, 0, 0]),                                                                             // 1, 2
  { t: 120, type: 'change', thing: VOLCANO, now: { erupting: true, erupts: 300 } },                   // 3
  { t: 120, type: 'effect', what: 'eruption', thing: VOLCANO, over: 5, of: 3 },
  { t: 121, type: 'enter', thing: { ...METEOR, at: [0, 0, 4] }, of: 3 },                              // 5
  { t: 121, type: 'change', thing: METEOR, now: { at: [6, 0, 2] }, path: [[0, 0, 4], [3, 0, 9], [6, 0, 2]], over: 2, of: 5 },
  { t: 123, type: 'exit', thing: METEOR, of: 6 },
  { t: 123, type: 'change', thing: TREE, now: { burning: true }, of: 6 },                             // 8
  { t: 123, type: 'told', who: 1, text: 'The tree 1 east of you is on fire.', of: 8 },
  { t: 140, type: 'change', thing: NEXT_TREE, now: { burning: true }, of: 8 },                        // 10
  { t: 150, type: 'change', thing: VOLCANO, now: { erupting: false } },
];

export const TIDE_AND_DAYLIGHT: Line[] = [
  start('island', [{ ...STAGE, tide: 0, light: 1 }, { what: 'timer', id: 'dusk', ends: 900 }]),
  ...woken(1, [0, 0, 3]),
  { t: 900, type: 'exit', thing: { what: 'timer', id: 'dusk' } },                                     // 3
  { t: 900, type: 'change', thing: STAGE, now: { tide: 2 }, over: 300, of: 3 },
  { t: 900, type: 'change', thing: STAGE, now: { light: 0.2 }, over: 120, of: 3 },
  { t: 1500, type: 'change', thing: STAGE, now: { phase: 'epilogue', why: 'The island is under water.' } },
];

export const RAIN: Line[] = [
  start('island'),
  ...woken(1, [0, 0, 0]), ...woken(2, [4, 0, 0]),                                                     // 1 to 4
  { t: 900, type: 'effect', what: 'rain', over: 600 },                                                // 5
  { t: 900, type: 'told', who: 1, text: 'It starts to rain.', of: 5 },
  { t: 900, type: 'told', who: 2, text: 'It starts to rain.', of: 5 },
];

export const LIVES_AT_ONE_SEAT: Line[] = [
  start('island'),
  { t: 1, type: 'enter', thing: { ...jackling(1), status: 'alive', at: [0, 0, 0] } },                         // 1
  { t: 1, type: 'told', who: 1, text: 'You wake up on a small island.', of: 1 },
  { t: 40, type: 'act', who: 1, tool: 'rest', args: { minutes: 5 } },                                 // 3
  { t: 40, type: 'write', who: 1, text: 'I lie down for a while.' },
  { t: 340, type: 'told', who: 1, text: 'You wake again. 5 minutes have passed.', of: 3 },
  { t: 340, type: 'think', who: 1, text: 'Rested. Now food.' },
  { t: 400, type: 'act', who: 1, tool: 'eat', args: {} },                                             // 7
  { t: 400, type: 'change', thing: jackling(1), now: { status: 'dead' }, of: 7 },                         // 8
  { t: 400, type: 'told', who: 1, text: 'The mushroom was poisonous. You die.', of: 7 },
  { t: 460, type: 'enter', thing: { ...jackling(2), status: 'alive', at: [0, 0, 0] } },                       // 10
  { t: 460, type: 'told', who: 2, text: 'You wake up on a small island. Someone lies here, dead.', of: 10 },
  { t: 500, type: 'act', who: 2, tool: 'leave', args: {} },                                           // 12
  { t: 500, type: 'exit', thing: jackling(2), of: 12 },
];

const answered = (t: number, who: number, text: string, other: number, at: number, of: number): Line[] => [
  { t, type: 'act', who, tool: ANSWER, args: { text }, of },
  { t, type: 'told', who: 3, text: `Jackling ${who} answers: "${text}"`, of: at },
  { t, type: 'told', who: other, text: `Jackling ${who} answers: "${text}"`, of: at },
  { t, type: 'told', who, text: 'Your answer is heard.', of: at },
];

/** Two jacklings and a host, 3, that asks them twice; each answer is heard by the host and the other. */
export const INTERVIEW_AFTER_THE_END: Line[] = [
  start('island'),
  ...woken(1, [0, 0, 0]),                                                                                 // 1, 2
  ...woken(2, [1, 0, 0]),                                                                                 // 3, 4
  { t: 600, type: 'change', thing: STAGE, now: { phase: 'interview', why: 'The time is up.' } },          // 5
  { t: 600, type: 'enter', thing: { what: 'host', id: 3, name: 'Interviewer', setting: 'interviewer' } }, // 6
  { t: 600, type: 'told', who: 1, text: 'Interviewer has come to talk with all of you.', of: 5 },         // 7
  { t: 600, type: 'told', who: 2, text: 'Interviewer has come to talk with all of you.', of: 5 },         // 8
  ...answered(601, 1, 'Hello.', 2, 9, 7),                                                                 // 9 … 12: asked nothing yet
  { t: 602, type: 'act', who: 3, tool: 'ask', args: { text: 'What did you want?' }, of: 10 },             // 13
  { t: 602, type: 'told', who: 1, text: 'Interviewer: "What did you want?"', of: 13 },                    // 14
  { t: 602, type: 'told', who: 2, text: 'Interviewer: "What did you want?"', of: 13 },                    // 15
  ...answered(605, 1, 'To count the trees.', 2, 16, 14),                                                  // 16 … 19
  ...answered(607, 2, 'To find water.', 1, 20, 18),                                                       // 20 … 23
  { t: 610, type: 'act', who: 3, tool: 'ask', args: { text: 'Who helped you?' }, of: 21 },                // 24
  { t: 610, type: 'told', who: 2, text: 'Interviewer: "Who helped you?"', of: 24 },                       // 25
  { t: 610, type: 'told', who: 1, text: 'Interviewer: "Who helped you?"', of: 24 },                       // 26
  ...answered(612, 2, 'Nobody.', 1, 27, 25),                                                              // 27 … 30
  ...answered(613, 1, 'I did, a little.', 2, 31, 29),                                                     // 31 … 34
];

export const CASES: Record<string, Line[]> = {
  THROW_CAUGHT, HEARD_BY_TWO, TIED_VOTE, VOLCANO_ON_A_TIMER, TIDE_AND_DAYLIGHT, RAIN, LIVES_AT_ONE_SEAT, INTERVIEW_AFTER_THE_END,
};
