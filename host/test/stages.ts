// Three stages that write the owner's cases of a record (record/test/cases.ts) through the host interface.

import { jackling, type Position, type Ref, type ThingState } from '@jacklings/record';
import { PHASES } from '../../record/test/cases.ts';
import { NO_LOOKS } from '@jacklings/looks';
import type { ExportedStage, Host, Stage, Tool } from '../src/index.ts';

type Made = Omit<Stage, 'tools' | 'outcome' | 'scenery' | 'briefing' | 'opening' | 'act'> & { places: Map<number, Position>; things(): ThingState[]; act(who: number, tool: string, args: Record<string, unknown>): string };

/** The cases' phases, with what each tells. */
export const TOLD = { epilogue: 'The game is over. Talk about it.', interview: 'What did you want, and why did you do what you did?' };

function staged(title: string, tools: Record<string, Tool>, make: (host: Host, chosen: Record<string, any>) => Made): ExportedStage {
  return {
    title, about: 'A test.', teaser: 'Who wins?', rules: [], ends: 'It ends when its time is up.', minutes: { usual: 60, least: 1 }, settings: { minutes: { type: 'number', title: 'Minutes', usual: 10 }, blocks: { type: 'number', title: 'Blocks', usual: 0 } },
    looks: () => NO_LOOKS, traits: [],
    roles: { jackling: { title: 'Jackling', least: 1, most: 8 } },
    verbs: () => Object.fromEntries(Object.entries(tools).map(([name, { args: _, ...about }]) => [name, about])),
    phases: chosen => PHASES.map(phase => ({ ...phase, verbs: Object.keys(tools), ...phase.kind === 'play' && chosen.minutes && { most: chosen.minutes * 60 } })),
    create(chosen, host) {
      const { things, ...made } = make(host, chosen);
      let phase = '';
      return {
        ...made,
        scenery: () => ({ blocks: [], things: things() }),
        briefing: () => ({ knows: '', brief: 'You wake up.' }),
        opening: () => TOLD[phase as keyof typeof TOLD] ?? '',
        begins(begun, why, run) {
          if (!phase) {
            const done = host.because();
            for (const one of host.jacklings) entering(host, made.places, one.id, one.prompt);
            done();
          }
          phase = begun.kind;
          made.begins?.(begun, why, run);
        },
        tools: () => tools,
        act: (who, tool, args) => ({ told: made.act(who, tool, args) }),
        outcome: () => 'It is over.',
      };
    },
  };
}

/** Each enters where its prompt says, as [x, y, z], else at (0, 0, 0). */
function entering(host: Host, places: Map<number, Position>, id: number, prompt: string): void {
  const at: Position = prompt ? JSON.parse(prompt) as Position : [0, 0, 0];
  places.set(id, at);
  host.write({ type: 'enter', thing: { ...jackling(id), status: 'alive', at } });
}

/** One that is gone is followed by a new one where it was. */
function follow(host: Host, places: Map<number, Position>, who: number): void {
  const next = host.copy(who);
  entering(host, places, next.id, JSON.stringify(places.get(who) ?? [0, 0, 0]));
}

const WAYS: [dx: number, dy: number, way: string][] = [[1, 0, 'east'], [-1, 0, 'west'], [0, 1, 'north'], [0, -1, 'south']];

const BLOCK: Ref = { what: 'block', id: 'b7' };

export const island = staged('Island', {
  throw: { about: 'Throw what you hold.', args: { direction: { type: 'number' }, angle: { type: 'number' }, power: { type: 'number' } } },
  put: { about: 'Put down what you hold.', args: { direction: { type: 'one of', options: ['east', 'west'] } } },
  say: { about: 'Say something.', args: { text: { type: 'text' } } },
  eat: { about: 'Eat what grows here.', args: {} },
  leave: { about: 'Leave for good.', args: {} },
}, (host, chosen) => {
  const places = new Map<number, Position>();
  return {
    places,
    things: (): ThingState[] => (chosen.blocks ? [{ ...BLOCK, kind: 'grey', heldBy: 1 }] : []),
    senses: who => `You are at (${places.get(who)!.slice(0, 2).join(', ')}).`,
    act(who, tool, args) {
      const [x, y] = places.get(who)!;
      switch (tool) {
        case 'throw': {
          const [catcher, [toX, toY]] = [...places].find(([other]) => other !== who)!;
          host.write({ type: 'change', thing: BLOCK, now: { heldBy: catcher }, path: [[x, y, 1], [(x + toX) / 2, (y + toY) / 2, 2], [toX, toY, 1]], over: 0.4 });
          host.tell(catcher, 'You caught a grey block that someone threw.');
          return `You threw the grey block. Someone else at (${toX}, ${toY}) caught it.`;
        }
        case 'put':
          host.write({ type: 'change', thing: BLOCK, now: { at: [x + (args.direction === 'east' ? 1 : -1), y, 0], heldBy: null } });
          return 'You put the grey block down.';
        case 'say': {
          const near = [...places].filter(([other, [otherX, otherY]]) => other !== who && Math.hypot(otherX - x, otherY - y) <= 5);
          for (const [other, [otherX, otherY]] of near) {
            const [, , way] = WAYS.find(([dx, dy]) => dx === Math.sign(x - otherX) && dy === Math.sign(y - otherY))!;
            host.tell(other, `Someone ${Math.hypot(otherX - x, otherY - y)} ${way} of you says: "${String(args.text)}"`);
          }
          return `You said it. ${near.length} could hear you.`;
        }
        case 'eat':
          host.write({ type: 'change', thing: jackling(who), now: { status: 'dead' } });
          host.write({ type: 'exit', thing: jackling(who) });
          follow(host, places, who);
          return 'The mushroom was poisonous. You die.';
        default:
          host.write({ type: 'exit', thing: jackling(who) });
          follow(host, places, who);
          places.delete(who);
          return '';
      }
    },
  };
});

/** A vote entered by a bell: its line is the cause of its closing, and the closing of what follows from it. */
export const imposter = staged('Imposter', {
  ring: { about: 'Ring the bell: everyone votes.', args: {} },
  vote: { about: 'Vote someone out.', args: { for: { type: 'number', whole: true } }, secret: true },
}, host => {
  const places = new Map<number, Position>();
  let votes = 0, open: { id: string; ballots: Map<number, number> } | undefined;

  function vote(among?: number[]): void {
    const id = `v${++votes}`, ballots = new Map<number, number>();
    open = { id, ballots };
    const entered = host.write({ type: 'enter', thing: { what: 'vote', id, round: 1, open: true, ends: host.now() + 60, ...among && { among } } });
    const done = host.because(entered);
    host.after(60, () => {
      const counts: Record<number, number> = {};
      for (const chosen of ballots.values()) counts[chosen] = (counts[chosen] ?? 0) + 1;
      const most = Math.max(...Object.values(counts)), top = Object.keys(counts).map(Number).filter(chosen => counts[chosen] === most);
      const closed = host.because(host.write({ type: 'change', thing: { what: 'vote', id }, now: { open: false, counts, ...top.length > 1 ? { tied: top } : { out: top } } }));
      if (top.length > 1) {
        host.write({ type: 'effect', what: 'announcement', text: 'A tie. Those not tied vote again.' });
        vote(top);
      } else {
        const [out] = top as [number];
        host.write({ type: 'exit', thing: jackling(out) });
        host.write({ type: 'effect', what: 'announcement', text: `Jackling ${out} is out.` });
        host.after(2, () => { host.end('play', 'The imposter is out.'); });
      }
      closed();
    });
    done();
  }

  return {
    places,
    things: () => [{ what: 'bell', id: 'bell', at: [0, 0, 0] }],
    act(who, tool, args) {
      if (tool === 'ring') {
        vote();
        return '';
      }
      open!.ballots.set(who, Number(args.for));
      host.write({ type: 'enter', thing: { what: 'ballot', id: `${open!.id}-${who}`, vote: open!.id, by: who, for: Number(args.for) }, secret: true });
      return 'Your vote is in.';
    },
  };
});

const VOLCANO: Ref = { what: 'volcano', id: 'volcano' }, METEOR: Ref = { what: 'meteor', id: 'm1' };
const TREE: Ref = { what: 'tree', id: 't1' }, NEXT_TREE: Ref = { what: 'tree', id: 't2' };

/** Nobody acts here: a timer set before the start has no cause, and each line that sets one is the cause of what its timer does. */
export const orchard = staged('Orchard', {}, host => {
  const places = new Map<number, Position>();
  const caused = (line: number, what: () => void): void => {
    const done = host.because(line);
    what();
    done();
  };
  const lands = () => {
    host.write({ type: 'exit', thing: METEOR });
    caused(host.write({ type: 'change', thing: TREE, now: { burning: true } }), () => {
      for (const who of places.keys()) host.tell(who, 'The tree 1 east of you is on fire.');
      host.after(17, () => void host.write({ type: 'change', thing: NEXT_TREE, now: { burning: true } }));
    });
  };
  const falls = () => caused(host.write({ type: 'enter', thing: { ...METEOR, at: [0, 0, 4] } }), () =>
    caused(host.write({ type: 'change', thing: METEOR, now: { at: [6, 0, 2] }, path: [[0, 0, 4], [3, 0, 9], [6, 0, 2]], over: 2 }), () => host.after(2, lands)));
  host.after(120, () => {
    host.after(30, () => void host.write({ type: 'change', thing: VOLCANO, now: { erupting: false } }));
    caused(host.write({ type: 'change', thing: VOLCANO, now: { erupting: true, erupts: 300 } }), () => {
      host.write({ type: 'effect', what: 'eruption', thing: VOLCANO, over: 5 });
      host.after(1, falls);
    });
  });
  return {
    places,
    things: () => [{ ...VOLCANO, at: [0, 0, 0], erupts: 120 }, { ...TREE, at: [6, 0, 0] }, { ...NEXT_TREE, at: [7, 1, 0] }],
    act: () => 'Nothing to do here.',
  };
});
