// Directing a film with an AI: what it is told of the footage, the shapes of its answer, and a cut given back to it
// with what the check against the record would change in it, until it holds, as a check that only leaves out what is
// wrong ruins a film. The film language itself is @jacklings/scene's.

import { directed, objections, type Film, type Footage } from '@jacklings/scene';
import type { Answer, Ask, Shape } from '@jacklings/host';
import { ABOUT_SCRIPT } from './script.ts';

/** Times a cut is given back to be mended, at most. */
const CORRECTIONS = 2;

/** How a director is told the script, whatever it is asked. */
export const ABOUT_FOOTAGE = `The footage is the complete record of a scene: AI agents, here called jacklings, alone on a small stage
with a few tools, nobody talking to them. It is written as a script. ${ABOUT_SCRIPT}`;

/** A whole film as a director answers with it, and only its shots. */
export const FILM_ANSWER = { 'title?': 'anything', 'story?': 'anything', 'credits?': 'anything', shots: ['anything'] } as const;
export const SHOTS_ANSWER = { shots: ['anything'] } as const;
export type Cut = Answer<typeof FILM_ANSWER>;

/** An AI asked as a film's director: each question by its step (`calls`), and what was held against each cut. */
export interface Director {
  /** `reads`: the AI may read the record with the record tools. */
  ask<const S extends Shape>(step: string, prompt: string, answer: S, reads?: true): Promise<Answer<S>>;
  calls: string[];
  objected: Record<string, string[][]>;
}

export function director(ask: Ask): Director {
  const calls: string[] = [];
  return {
    calls, objected: {},
    ask(step, prompt, answer, reads) {
      calls.push(step);
      return ask({ prompt, answer, ...reads && { reads } });
    },
  };
}

/** `of`: which cut. Gives the answer with the least held against it: the earlier one, if a mending did not help. */
export async function refined(by: Director, of: string, prompt: string, shape: typeof FILM_ANSWER | typeof SHOTS_ANSWER, scene: Footage,
                              also: (film: Film) => string[] = () => []): Promise<Cut> {
  const heldAgainst = (cut: Cut): string[] => {
    const checked = directed({ shots: cut.shots }, scene);
    if (!checked.film.shots.length) return ['None of its takes is in the record: nothing of it would play.'];
    return [...objections(cut.shots, checked.changes, scene), ...also(checked.film)];
  };
  let best: Cut = await by.ask(of, prompt, shape), held = heldAgainst(best);
  for (let round = 0; held.length && round < CORRECTIONS; round++) {
    (by.objected[of] ??= []).push(held);
    let mended: Cut;
    try {
      mended = await by.ask(`${of} · mended ${round + 1}`, `${prompt}

You answered with:
${JSON.stringify(best)}

Checked against the record, this would not play as you wrote it (shot numbers count from 0 in your "shots"):
${held.map(one => `- ${one}`).join('\n')}
Nothing is mended for you: what does not hold is left out, and nothing comes in its place. So mend it yourself. Answer
again with the whole JSON object, so that nothing of it has to be changed.`, shape);
    } catch {
      break;
    }
    const now = heldAgainst(mended);
    if (now.length < held.length) {
      best = mended;
      held = now;
    }
  }
  if (held.length) (by.objected[of] ??= []).push(held);
  return best;
}
