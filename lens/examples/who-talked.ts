import { lens, spoken } from '@jacklings/lens';

/** Counts who said how much. Needs no AI. */
export default lens({
  title: 'Who talked',
  about: 'How often each jackling spoke.',
  makes: ['table'],
  make({ scene }) {
    const times = new Map<number, number>();
    for (const line of scene.record)
      if (line.type === 'act' && spoken(line, scene.looks)) times.set(line.who, (times.get(line.who) ?? 0) + 1);
    return { table: { title: 'Who talked', columns: ['Jackling', 'Times'], rows: [...times].map(([jackling, n]) => [scene.called(jackling), n]) } };
  },
});
