// The entry `@jacklings/player`: the player, the brands of the makers of AIs, and what a page
// that shows scenes needs of their format.

export { Player, type PlayerOptions } from './player.ts';
export type { By } from './maker.ts';
export type { More } from './info/shown.ts';
export { brand, logo, makerOf, MARKS_NOTICE, MIND_BRANDS, type Brand } from './brands.ts';
export { EXTENSION, FORMAT, isLive, pack, unpack, checkedBundle,
         filmOf, filmSeconds, MOST_FOCUS, MOST_TEASER, MOST_TITLE, named, ownWords, teaser, wordsOf } from '@jacklings/scene';
export type * from '@jacklings/scene';
export { SAVINGS, USUAL_SAVING, isSaving, startOf, type Line, type Saving, type ThingState } from '@jacklings/record';
export type { Looks } from '@jacklings/looks';
