// The film of the tests' own release: cut from the scene, then screened, by two questions. It builds on the review's
// chapters, as the film of the library does, so the review comes first.

import { lens } from '@jacklings/lens';

export default lens({
  title: 'Film',
  about: 'Cuts a film of the scene.',
  uses: ['chapters'],
  makes: ['film'],
  async make({ scene, ask, focus = '' }) {
    const cut = await ask({
      prompt: `Cut a film of this scene. ${focus}\n\n${scene.script()}`,
      answer: { title: 'text', story: 'text', shots: [{ shot: 'text', from: 'number', to: 'number', seconds: 'number', on: 'number', 'cover?': 'switch' }] },
    });
    const { verdict } = await ask({ prompt: `You are the supervising editor. ${cut.story}`, answer: { verdict: 'text', notes: ['text'] } });
    return { film: { title: cut.title, shots: cut.shots.map(({ cover, ...shot }) => ({ ...shot, shot: 'take' as const, ...cover && { cover: true as const } })) }, data: { story: cut.story, verdict } };
  },
});
