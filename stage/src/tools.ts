// A stage's verbs as the tools its jacklings are offered. A verb done to a thing gets the arguments
// that say what and where, and is left out if no thing on the stage lets it be done.

import type { ActAnswer, Arg, Args, Tool } from '@jacklings/host';
import { JACKLING } from '@jacklings/record';
import { HEIGHT, POSITION, REACH, WHERE, whatOf } from './aim.ts';
import type { Built } from './define.ts';
import { isBody, withArticle, type Jackling, type Thing, type Verb, type VerbArgs } from './sdk.ts';
import type { Places } from './places.ts';
import type { Piece, World } from './world.ts';

/** Of a verb whose code waits: what follows once it is through, run as a moment of its act. */
export type Later = () => ActAnswer;

export interface Offered {
  tool: Tool<VerbArgs>;
  /** The things it is done to, if only some. */
  on?: string[];
  run(world: World, me: Piece, args: any): ActAnswer | Promise<Later>;
}

/** By the thing's own deed, or by its usual way where the thing says nothing of it or says `true`. */
export const canBe = (verb: Verb, thing: Thing, what: string): boolean => {
  const on = thing.on?.[verb.name];
  return typeof on === 'function' || (!!verb.does && (on === true || (on === undefined && !!verb.usually?.(thing, what))));
};

/** What a thing answers when the verb cannot be done to it. */
const refused = (verb: Verb, thing: Thing): string | undefined => {
  const on = thing.on?.[verb.name];
  return typeof on === 'string' ? on : undefined;
};

const HERE = 'here';

/** Of a verb that can be done alone: it points where it stands, whatever it calls what is there, and nothing there lets it be done. */
function atNothing(verb: Verb, world: World, me: Piece, { what, where, height }: { what?: string; where?: string; height?: number }): boolean {
  if (!verb.alone || (what !== undefined && where === undefined)) return false;
  const pointed = world.point(me, where ?? HERE, { ...height !== undefined && { height } });
  return typeof pointed !== 'string' && !pointed.hand && String(pointed.at) === String(me.at) && !pointed.things.some(one => canBe(verb, world.thingOf(one.thing)!, one.thing.what));
}

function doneTo(verb: Verb, world: World, me: Piece, args: { what?: string; where?: string; height?: number }): ActAnswer | Promise<Later> {
  if (atNothing(verb, world, me, args)) return world.does(verb.name, me, args, () => verb.does!(world, me as unknown as Jackling, args, undefined as never));
  const pointed = world.point(me, args.where ?? HERE, args);
  if (typeof pointed === 'string') return { told: pointed, refused: true };
  const { things } = pointed, found = things.find(one => canBe(verb, world.thingOf(one.thing)!, one.thing.what));
  if (!found) {
    const [first] = things, does = verb.called ?? verb.name;
    if (!first) return { told: `There is nothing to ${does} at ${world.said(me, pointed.cell)}.`, refused: true };
    return { told: things.map(one => refused(verb, world.thingOf(one.thing)!)).find(Boolean) ?? `You cannot ${does} ${isBody(first.thing) ? first.called : withArticle(first.called)}.`, refused: true };
  }
  world.turn(me, [found.cell[0] - me.cell[0], found.cell[1] - me.cell[1]]);
  const thing = found.thing as Piece;
  if (!verb.does) return world.deed(thing, verb.name, { by: me as unknown as Jackling, args });
  const by = me as unknown as Jackling, after = (answer: ActAnswer): ActAnswer => (answer.refused ? answer : world.followed(answer, world.deed(thing, verb.name, { by, args })));
  const answer = world.does(verb.name, me, args, () => verb.does!(world, by, args, found), thing);
  return 'then' in answer ? answer.then(later => () => after(later())) : after(answer);
}

/** What and where it is done to, which may be left out if it can be done alone. */
function pointing({ alone }: Verb, what: Arg): Args {
  const args = { what, where: { ...WHERE, about: `${WHERE.about}: ${REACH}` } };
  return alone ? Object.fromEntries(Object.entries(args).map(([name, arg]) => [name, { ...arg, optional: true, about: `left out: ${alone}. Else ${arg.about}` }])) : args;
}

export function offered(verbs: Verb[], built: Built, places: Places): Record<string, Offered> {
  const tools: Record<string, Offered> = {};
  const told = (args: Record<string, any>) => Object.fromEntries(Object.entries(args).map(([name, arg]) =>
    [name, arg.about ? { ...arg, about: arg.about.replaceAll(POSITION, places.example) } : arg]));
  for (const verb of verbs) {
    const tool = (args: Record<string, any>): Tool<VerbArgs> => ({ about: verb.about, args: told(args), ...verb.needed && { needed: true }, ...verb.secret && { secret: true } });
    if (verb.to !== 'thing') {
      tools[verb.name] = { tool: tool(verb.args), run: (world, me, args) => world.does(verb.name, me, args, () => verb.does!(world, me as unknown as Jackling, args, undefined as never)) };
      continue;
    }
    const things = [...built.things].filter(([, { what, thing }]) => canBe(verb, thing, what)).map(([name, { thing }]) => thing.called ?? `${name} block`);
    const jacklings = canBe(verb, built.jackling, JACKLING);
    const on = [...things, ...jacklings ? ['other jacklings'] : []];
    if (!on.length && !verb.alone) continue;
    const what = whatOf([...things.slice(0, 3), ...jacklings ? ['someone'] : []]);
    tools[verb.name] = { tool: tool({ ...pointing(verb, what), height: HEIGHT, ...verb.args }),
                         ...!verb.usually && { on }, run: (world, me, args) => doneTo(verb, world, me, args) };
  }
  return tools;
}
