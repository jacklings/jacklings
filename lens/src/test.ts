// For testing a lens: runs it directly on a scene, with what other lenses made in its layers and the answers to its
// questions scripted, and keeps and checks what it made as whoever runs it for real does. No AI, no sandbox.

import { EMPTY_STAGE, FORMAT, jacklingLook, type Bundle, layerChecked, type LeftOut, type Member, type Shows } from '@jacklings/scene';
import { fitted, forLens, keptOf, type Finished, type LensDefinition, type LensMade, type Shape } from '@jacklings/host';
import { NO_LOOKS } from '@jacklings/looks';
import { jacklingsOf, type Line } from '@jacklings/record';

export interface Question { prompt: string; answer: Shape }

/** In the order it asks, or worked out from each question. An Error is a question nobody answered. */
export type Answers = readonly unknown[] | ((question: Question, nth: number) => unknown);

export interface Ran {
  made: LensMade;
  shows: Shows;
  dropped: number;
  leftOut: LeftOut[];
  asked: Question[];
  progress: [done: number, doing?: string][];
}

export async function run(lens: LensDefinition, scene: Finished, { answers = [], focus }: { answers?: Answers; focus?: string } = {}): Promise<Ran> {
  const asked: Question[] = [], progress: Ran['progress'] = [];
  const ask = async (question: Question): Promise<unknown> => {
    const nth = asked.push(question) - 1;
    if (typeof answers !== 'function' && nth >= answers.length) throw new Error(`No answer is scripted for question ${nth + 1}: ${question.prompt.slice(0, 200)}`);
    const answer: unknown = typeof answers === 'function' ? answers(question, nth) : answers[nth];
    if (answer instanceof Error) throw answer;
    const fit = fitted(question.answer, answer);
    if (fit === undefined) throw new Error(`The answer scripted for question ${nth + 1} is not of the shape ${JSON.stringify(question.answer)}.`);
    return JSON.parse(JSON.stringify(fit)) as unknown;
  };
  const given = await lens.make({
    scene: forLens(scene, { id: 'tested', uses: lens.uses ?? [] }), ...focus && { focus },
    ask: ask as never,
    progress: (done, doing) => { progress.push(doing === undefined ? [done] : [done, doing]); },
  });
  const made = JSON.parse(JSON.stringify(given)) as LensMade;
  return { made, ...layerChecked(keptOf(lens, made), scene.record, scene.looks), asked, progress };
}

/** The stage's looks call the tool `say` speech. Each jackling of the record is a member: one `jacklings` gives, else one that plays the first actor. */
export function sceneOf(record: Line[], more: Partial<Pick<Bundle, 'jacklings' | 'looks' | 'layers'>> & { stage?: Partial<Bundle['stage']> } = {}): Bundle {
  return {
    format: FORMAT,
    about: { id: 'k7pm2xq9fte', state: 'done', ended: { why: 'Ended by hand.', by: 'hand' } },
    jacklings: jacklingsOf(record).map(({ id }): Member => more.jacklings?.find(one => one.number === id)
      ?? { number: id, name: `Jackling ${id}`, actor: 0, role: '', model: '', look: jacklingLook(`Jackling ${id}`) }),
    record, looks: more.looks ?? { ...NO_LOOKS, acts: { say: { words: 'text' } } },
    stage: { ...EMPTY_STAGE, card: { title: 'Meadow', about: 'A meadow.', teaser: 'Who finds the meadow?' }, ...more.stage },
    layers: more.layers ?? [], usage: {}, cover: null,
  };
}
