// A small stage and small lenses, as their entries would export them.

import { jackling, type Position } from '@jacklings/record';
import { NO_LOOKS } from '@jacklings/looks';
import type { ExportedStage, LensDefinition, Trait, TraitKind, TraitMaker, Tool } from '../src/index.ts';

const TOOLS: Record<string, Tool> = {
  ring: { about: 'Ring the bell in a while.', args: { seconds: { type: 'number', min: 1 } } },
  hush: { about: 'Stop the bell before it rings.', args: {} },
  peek: { about: 'Have everyone told the time when they next listen.', args: {} },
  knock: { about: 'Knock, and wait until someone opens.', args: {} },
  open: { about: 'Open the door.', args: {} },
  roll: { about: 'Roll the die, unseen.', args: {}, secret: true },
};

const BELL = { what: 'bell', id: 'bell' };

/** A maker as the SDK makes one: it needs no options, and is always the same trait. */
export const maker = (kind: TraitKind, name: string, about: string, brings: () => TraitMaker[] = () => []): TraitMaker => {
  let made: Trait | undefined;
  const make = () => (made ??= { kind, name, about, maker: make as TraitMaker, brings: brings() });
  return Object.defineProperties(make, { name: { value: name }, kind: { value: kind }, about: { value: about } }) as unknown as TraitMaker;
};

/** A JackPack's: sowing, a field that brings it, and seeds it does not export, which the field brings too; and another's, ploughing. */
export const plough = maker('verb', 'plough', 'Plough a field.');
export const sow = maker('verb', 'sow', 'Sow a field.');
const seeds = maker('thing', 'seeds', 'Seeds to sow.');
export const field = maker('thing', 'field', 'A field to sow, to plough.', () => [sow, seeds, plough]);
/** The belfry's own. */
const bell = maker('thing', 'bell', 'A bell.');

export const belfry: ExportedStage = {
  title: 'Belfry', about: 'A bell, a door and a die.', teaser: 'Who wins?', rules: ['The bell rings when it is rung.'], ends: 'It ends when the bell has rung twice.',
  minutes: { usual: 60, least: 1 },
  settings: { bells: { type: 'number', title: 'Bells', usual: 1 } },
  traits: [bell(), field(), sow(), seeds(), plough()],
  looks: () => ({
    ...NO_LOOKS,
    shapes: { bell: { parts: [{ size: [8, 8, 8], at: [0, 0, 0] }] } },
    blocks: { bell: { colour: '#d9b24a', shape: 'bell' } },
    acts: { ring: { icon: 'bell' } },
    effects: { rings: { shows: [{ shows: 'shakes', by: 0.1 }] } },
    highlights: { acts: ['ring'], effects: ['rings'] },
  }),
  roles: { ringer: { title: 'Ringer', least: 1, most: 4 } },
  verbs: () => Object.fromEntries(Object.entries(TOOLS).map(([name, { args: _, ...about }]) => [name, about])),
  phases: () => [{ kind: 'play', most: 300, verbs: Object.keys(TOOLS) }, { kind: 'epilogue', most: 60, verbs: ['roll', 'wait'], reveals: true }],
  create(chosen, host) {
    const here = new Set<number>(), knocking: ((answer: string) => void)[] = [];
    const at: Position = [Math.floor(host.random() * 10), Math.floor(host.random() * 10), 0];
    let cancel: (() => void) | null = null, rung = 0, phase = 0;
    const rings = () => {
      cancel = null;
      const done = host.because(host.write({ type: 'effect', what: 'rings', thing: BELL }));
      for (const who of here) host.tell(who, 'The bell rings.');
      if (++rung === 2) host.end('play', 'The bell has rung twice.');
      done();
    };
    return {
      scenery: () => ({ blocks: [], things: [{ ...BELL, at }] }),
      briefing: () => ({ knows: 'You ring.', brief: 'Ring.' }),
      opening: () => (phase === 1 ? 'Now talk about it.' : ''),
      senses: who => `You are number ${who}, by the bell at (${at[0]}, ${at[1]}).`,
      tools: () => TOOLS,
      act(who, tool, args) {
        const told = answer(who, tool, args);
        return typeof told === 'string' ? { told } : told.then(text => ({ told: text }));
      },
      begins(begun) {
        if (!here.size) {
          for (const { id } of host.jacklings) here.add(id);
          for (const id of here) host.write({ type: 'enter', thing: { ...jackling(id), status: 'alive', at: [id, 0, 0] } });
          return;
        }
        phase = begun.kind === 'epilogue' ? 1 : 0;
        host.write({ type: 'effect', what: 'announcement', text: `The ${begun.kind} begins.` });
      },
      ends: by => (by === 'time' ? `Time is up after ${chosen.bells} bells.` : undefined),
      outcome: () => `${rung} of ${chosen.bells} bells rang.`,
    };

    function answer(who: number, tool: string, args: Record<string, unknown>): string | Promise<string> {
        switch (tool) {
          case 'ring':
            cancel = host.after(Number(args.seconds), rings);
            return `The bell will ring in ${String(args.seconds)} s.`;
          case 'hush': {
            const was = cancel;
            cancel?.();
            cancel = null;
            return was ? 'You stop the bell.' : 'The bell is still.';
          }
          case 'peek':
            for (const other of here) host.tell(other, () => `It is second ${host.now()} of ${host.now() + (host.left() ?? Infinity)}, ${new Date(host.began + host.now() * 1000).toISOString()}.`, { about: 'time', quiet: true });
            return 'They will be told.';
          case 'knock': return new Promise(answer => { knocking.push(answer); });
          case 'open': {
            for (const answer of knocking.splice(0)) answer(`Number ${who} opens.`);
            return 'You open the door.';
          }
          case 'roll': return `You roll ${Math.floor(host.random() * 6) + 1}.`;
          default: throw new Error(`The belfry has no ${tool}.`);
        }
    }
  },
};

export const counted: LensDefinition = {
  title: 'Bells', about: 'How often the bell rang.', makes: ['table'], make: ({ scene }) => ({ table: { title: 'Bells', columns: ['Rang'], rows: [[scene.record.filter(line => line.type === 'effect' && line.what === 'rings').length]] } }),
};

/** What the belfry's manifest says of its traits. */
export const BELFRY_TRAITS = [{ kind: 'verb', name: 'plough', about: 'Plough a field.', pack: '@tom/tools' }, { kind: 'verb', name: 'sow', about: 'Sow a field.', pack: '@tom/farming' },
  { kind: 'thing', name: 'bell', about: 'A bell.' }, { kind: 'thing', name: 'field', about: 'A field to sow, to plough.', pack: '@tom/farming' }, { kind: 'thing', name: 'seeds', about: 'Seeds to sow.', pack: '@tom/farming' }];

/** What @tom/farming lists: what it exports of its own. */
export const FARMING = [
  { kind: 'verb', name: 'sow', about: 'Sow a field.' },
  { kind: 'thing', name: 'field', about: 'A field to sow, to plough.' },
];

export const turning: LensDefinition = {
  title: 'Turning points', about: 'The moments after which the scene could not have gone back.', makes: ['words', 'table'],
  async make({ scene, ask, focus = '', progress }) {
    progress(0, 'reading');
    const found = await ask({ prompt: `Find the turning points of the ${scene.record.length} lines. ${focus}`, answer: { points: [{ line: 'number', 'why?': 'text' }] } });
    progress(0.5);
    const named = await ask({ prompt: `Name a scene with ${found.points.length} turning points in ${scene.stage.card.title}.`, answer: 'text' });
    return { words: { name: named }, table: { title: 'Turning points', columns: ['Line', 'Why'], rows: found.points.map(point => [point.line, point.why ?? '']) }, data: { asked: 2 } };
  },
};

export const broken: LensDefinition = {
  title: 'Broken', about: 'Gives up when its question is refused.', makes: ['words'],
  async make({ ask }) { return { words: { name: await ask({ prompt: 'A name?', answer: 'text' }) } }; },
};
