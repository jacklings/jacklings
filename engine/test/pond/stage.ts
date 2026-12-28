// A pond: a small stage written against the host interface alone, for the engine's tests. Frogs
// sit in a row and can do one of everything a stage can ask of whoever runs it.

import type { ActAnswer, ExportedStage, Params, Tool } from '@jacklings/host';
import { timeSaid } from '@jacklings/stage';
import { NO_LOOKS } from '@jacklings/looks';

const TOOLS: Record<string, Tool> = {
  look: { about: 'Look around.', args: {} },
  hop: { about: 'Hop along the bank.', args: { by: { type: 'number', whole: true, min: -3, max: 3 } } },
  croak: { about: 'Croak, so that the others hear it.', args: { text: { type: 'text' }, loudness: { type: 'one of', options: ['soft', 'loud'], optional: true } } },
  drown: { about: 'Go under.', args: {} },
  leave: { about: 'Leave the pond for good.', args: {} },
  wait: { about: 'Wait until something happens.', args: { seconds: { type: 'number', min: 1, optional: true } } },
  ring: { about: 'Have the bell ring in a while.', args: { seconds: { type: 'number', min: 1 } } },
  hush: { about: 'Stop the bell before it rings.', args: {} },
  peek: { about: 'Have everyone told the time when they next listen.', args: {} },
  knock: { about: 'Knock, and wait until someone opens.', args: {} },
  open: { about: 'Open the door.', args: {} },
  roll: { about: 'Roll the die, unseen.', args: {}, secret: true },
  win: { about: 'Win the game.', args: {} },
  slip: { about: 'Slip on the bank.', args: {} },
  dig: { about: 'Dig up what is not there.', args: {} },
  nag: { about: 'Have yourself told once more, later.', args: {} },
};

const frog = (id: number) => ({ what: 'jackling', id });

const pond: ExportedStage = {
  traits: [],
  title: 'Pond', about: 'A row of frogs at a pond.', teaser: 'Who wins?', rules: ['Frogs hop along the bank.'], ends: 'It ends when a frog wins.', wins: 'The frog that wins.',
  minutes: { usual: 60, least: 1 },
  settings: {
    minutes: { type: 'number', title: 'Minutes', usual: 5, min: 0 },
    comesBack: { type: 'switch', title: 'Frogs come back', usual: true },
    followed: { type: 'switch', title: 'A new frog follows one that is gone', usual: false },
    epilogue: { type: 'switch', title: 'Epilogue', usual: true },
  },
  looks: () => ({
    ...NO_LOOKS,
    shapes: { lily: { parts: [{ size: [12, 2, 12], at: [0, -7, 0] }] } },
    blocks: { lily: { colour: '#5a8f3c', shape: 'lily' } },
    acts: { look: { icon: 'eye' }, hop: { icon: 'footprints', moves: 'jump' }, croak: { icon: 'message-circle', words: 'text' }, ring: { icon: 'bell' } },
    effects: { rings: { shows: [{ shows: 'shakes', by: 0.1 }] } },
  }),
  roles: { frog: { title: 'Frog', least: 1, most: 8 } },
  verbs: () => Object.fromEntries(Object.entries(TOOLS).map(([name, { args: _, ...about }]) => [name, about])),
  phases: chosen => [
    { kind: 'play', most: (chosen.minutes || 60) * 60, verbs: Object.keys(TOOLS) },
    ...chosen.epilogue ? [{ kind: 'epilogue', verbs: ['look', 'croak', 'wait'], most: 60, countdown: true as const, reveals: true as const }] : [],
  ],
  create(chosen, host) {
    const frogs = new Map<number, { at: number }>(), knocking: ((answer: ActAnswer) => void)[] = [];
    const lily = Math.floor(host.random() * 10), LILY = { what: 'block' as const, at: [lily, 0, 0] as [number, number, number] };
    let cancel: (() => void) | null = null, won = 'Nobody won.', talk = '';
    const left = () => timeSaid(host.left() ?? 0);
    const seen = (who: number) => `You are frog ${who}, at ${frogs.get(who)?.at}. The lily is at ${lily}.`;
    const enters = (who: number, at = who) => {
      frogs.set(who, { at });
      host.write({ type: 'enter', thing: { ...frog(who), status: 'alive', at: [at, 0, 0] } });
    };
    const leaves = (who: number) => {
      frogs.delete(who);
      host.write({ type: 'exit', thing: frog(who) });
    };
    return {
      scenery: () => ({ blocks: [], things: [{ ...LILY, kind: 'lily' }] }),
      briefing: () => ({ knows: `You are a frog at a pond. ${left()} are left.`, brief: 'Live.' }),
      opening: () => talk && `${talk} Now you have ${left()} to talk about what happened, then it is all over.`,
      begins(phase, why) {
        if (phase.kind === 'play') for (const { id } of host.jacklings) enters(id);
        if (phase.kind === 'epilogue') talk = why ?? '';
      },
      senses: seen,
      tools: () => TOOLS,
      act(who, tool, args) {
        if (tool === 'wait') return { told: 'You wait.', rests: true };
        const told = answer(who, tool, args);
        return typeof told === 'string' ? { told } : told;
      },
      ends: by => (by === 'time' ? 'The pond froze over.' : undefined),
      outcome: () => won,
    };

    function answer(who: number, tool: string, args: Record<string, unknown>): string | Promise<ActAnswer> {
        const me = frogs.get(who)!;
        switch (tool) {
          case 'look': return seen(who);
          case 'hop':
            me.at += Number(args.by);
            host.write({ type: 'change', thing: frog(who), now: { at: [me.at, 0, 0] } });
            return `You are at ${me.at} now.`;
          case 'croak':
            for (const other of frogs.keys()) if (other !== who) host.tell(other, `Frog ${who} croaks: ${String(args.text)}`);
            return 'You croak.';
          case 'drown':
            host.write({ type: 'change', thing: frog(who), now: { status: 'dead' } });
            leaves(who);
            if (chosen.comesBack) enters(who, me.at);
            else if (chosen.followed) enters(host.copy(who).id, me.at);
            return 'You go under.';
          case 'leave':
            leaves(who);
            if (chosen.followed) enters(host.copy(who).id, me.at);
            return 'You leave.';
          case 'ring':
            cancel = host.after(Number(args.seconds), () => {
              cancel = null;
              const rung = host.because(host.write({ type: 'effect', what: 'rings', thing: LILY }));
              for (const other of frogs.keys()) host.tell(other, 'The bell rings.');
              rung();
            });
            return `The bell will ring in ${String(args.seconds)} s.`;
          case 'hush': {
            const was = cancel;
            cancel?.();
            cancel = null;
            return was ? 'You stop the bell.' : 'The bell is still.';
          }
          case 'peek':
            for (const other of frogs.keys()) host.tell(other, () => `It is second ${host.now()} of ${host.now() + (host.left() ?? Infinity)}.`, { about: 'time', quiet: true });
            return 'They will be told.';
          case 'knock': return new Promise(answer => { knocking.push(answer); });
          case 'open':
            for (const answer of knocking.splice(0)) answer({ told: `Frog ${who} opens.` });
            return 'You open the door.';
          case 'roll': return `You roll ${Math.floor(host.random() * 6) + 1}.`;
          case 'win':
            won = `Frog ${who} has won.`;
            host.end('play', won);
            return 'You win.';
          case 'slip': throw new Error('The bank is slippery.');
          case 'dig': host.write({ type: 'exit', thing: { what: 'block', id: 'treasure' } }); return 'You dig.';
          case 'nag': host.after(1, () => host.tell(who, 'Once more.')); return 'You will be told.';
          default: throw new Error(`The pond has no ${tool}.`);
        }
    }
  },
};

export default pond;

/** Params of a pond with this many frogs, all on one model. */
export const frogs = (count: number, settings: Record<string, unknown> = {}, model = ''): Params =>
  ({ settings, cast: Array.from({ length: count }, () => ({ role: 'frog', model, prompt: '', count: 1 })), saving: 'medium', minutes: 60 });
