// A lens of the tests' own release that asks no AI: it marks every look around.

import { lens } from '@jacklings/lens';

export default lens({
  title: 'Looks',
  about: 'Marks every look around.',
  makes: ['marks'],
  make: ({ scene }) => ({ marks: scene.record.flatMap((line, step) => (line.type === 'act' && line.tool === 'look' ? [{ steps: [step], jackling: line.who, text: 'Looked around.' }] : [])) }),
});
