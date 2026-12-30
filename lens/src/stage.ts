// What a stage says of itself, in words for an AI: the one place a lens has it from.

import type { StageShown } from '@jacklings/scene';

export function stageSaid({ card, rules, ends, wins }: StageShown): string {
  return [
    `The stage: ${card.title}. ${card.about}`,
    rules.length && `How its world works: ${rules.join(' ')}`,
    (ends || wins) && `How a scene ends there: ${[ends, wins].filter(Boolean).join(' ')}`,
    card.watch && `What to watch for there: ${card.watch}`,
  ].filter(Boolean).join('\n');
}
