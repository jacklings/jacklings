import { lens } from '@jacklings/lens';

/** Asks an AI where the scene turned. */
export default lens({
  title: 'Turning points',
  about: 'The moments after which the scene could not have gone back.',
  makes: ['marks'],
  async make({ scene, ask, focus }) {
    const found = await ask({
      prompt: `Find the turning points of this scene.${focus ? ` ${focus}` : ''}\n\n${scene.script()}`,
      answer: { points: [{ step: 'number', why: 'text' }] },
    });
    return { marks: found.points.map(point => ({ steps: [point.step], text: point.why })) };
  },
});
