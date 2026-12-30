// `defineStage` turns what an author writes of a block stage into the stage whoever runs scenes asks for: its
// settings, roles, phases and verbs, the traits it has, the looks cut out of its things, and the world
// of each scene.

import { ROLES, cardProblem, textOf, traitKey, usual, type ActAnswer, type Args, type Chosen, type ExportedStage, type Given, type Host, type Minutes, type Phase, type Role, type Settings, type StageText } from '@jacklings/host';
import { SECTIONS, checkedLooks, type ActLook, type Look, type Looks, type Shape, type StageLook } from '@jacklings/looks';
import { BLOCK, allPhases, markOf } from '@jacklings/record';
import { type BodyThing, type Cell, type Events, type Thing, type LookOf, type Option, type Stage, type Text, type Verb } from './sdk.ts';
import { abilitiesOf, type Able } from './abilities.ts';
import { gathered, jacklingOf, stageOf, worn, type Effect, type PhaseTrait, type ShapeTrait, type Sight, type ThingTrait, type Trait } from './trait.ts';
import { placesOf } from './places.ts';
import { Running } from './running.ts';
import { offered } from './tools.ts';

/** One stretch of a scene: the verbs it offers, its opening, which each jackling is told as it begins, and when it is over before its time.
 *  Its kind names it: no other phase of the stage has it. */
export interface PhaseOf {
  kind: string;
  title?: string;
  /** Seconds it lasts at most. Without, until it ends itself or the scene's time is up. */
  most?: number;
  /** Viewers are shown the time left. */
  countdown?: true;
  reveals?: true;
  /** Every jackling that was ever in the world takes part, the dead and those that left too: as it begins fresh, who is out comes back where it was last, alive.
   *  Without, it goes on with those in the world. */
  everyone?: true;
  verbs: Verb[];
  /** What one is told that tries a verb this phase does not offer, before the verbs it does: why, in the words of its world. Without: "You cannot do that now." */
  notNow?: string;
  opening?: Text;
  /** As it begins fresh, after who waited to enter has entered, and of a phase for `everyone`, who was out has come back: not as it goes on after its own line. */
  begins?(stage: Stage): void;
  /** Asked after every moment while it runs: why it is over, if it is. */
  ends?(stage: Stage): string | undefined | void;
  /** Its own line, which begins only by `starts` or `stage.begin`: while a phase of it goes on, this one waits (its time, verbs and `ends`), and goes on when its line is through. */
  phases?: PhaseOf[];
  /** The phase trait it is, if it is one: its parts are that trait's. */
  trait?: PhaseTrait;
  /** It is run with a host, which takes part in it with the jacklings. */
  host?: HostOf;
  /** Every jackling in the world went quiet while it runs: nobody does or says anything, and nothing wakes them (see `quiet`). */
  quieted?(stage: Stage): void;
  /** Whether it runs, and why. Asked as its line reaches it: if not, the line goes on past it.
   *  Of a phase in another's own line, also after every moment while that one runs: it begins when this comes to hold, not while it goes on holding,
   *  so a phase that ended does not begin again until this stopped holding and holds again. `stage.begin` begins it whatever this says. */
  starts?(stage: Stage): string | undefined | void;
}

/** A tool only a host has. A host does nothing in the world, also where it stands in it, so it acts on the stage alone; its `look` is how viewers are shown its act, as a verb's. */
export interface HostTool<A extends Args = any> {
  about: string;
  args: A;
  look?: ActLook;
  does(stage: Stage, args: Given<A>): ActAnswer;
}

/** A host: the AI of the stage's `ai` setting `setting`, a mind that takes part in a phase with the jacklings and is none of them: it does none of the verbs, and nothing that counts the jacklings counts it. It is called by
 *  the setting's title. It knows `knows`, is told `brief` as the phase begins, and acts with `tools`, while its phase runs. A later phase with a host of the
 *  same setting has the same one, told its own `brief`. The stage tells it things with `stage.tellHost`.
 *  With `at`, a cell, it stands there, or at the free place nearest to it, from when its phase begins until one goes on that is not its own: the jacklings and viewers see it, and what it says
 *  is said there. `faces`: the cell it looks to. Without `at` it has no body. */
export interface HostOf {
  setting: string;
  knows: string;
  brief: string | ((stage: Stage) => string);
  tools: Record<string, HostTool>;
  at?: Cell | ((stage: Stage) => Cell);
  faces?: Cell;
}

/** A part the stage writes: what its jacklings know (their system prompt, the prompt they are given after it), and their brief, which they are told first. */
export interface RoleOf extends Role {
  knows?: Text;
  brief?: Text;
  /** What its jacklings can do, where it is not as the stage says. */
  abilities?: Able;
}

export interface Definition<S extends Settings> extends StageText {
  settings: S;
  /** How long a scene runs, in minutes: the person sets it, at least `least`; when it is up, the scene ends, whatever phase goes on. */
  minutes: Minutes;
  /** Its phases, by the scene's settings and the minutes it runs, to share out among them. */
  phases(chosen: Chosen<S> & Record<string, any>, minutes: number): PhaseOf[];
  /** The things it places, by their traits; what they bring comes along. */
  things?: ThingTrait[];
  /** Effects it shows that none of its traits brings. */
  effects?: Effect[];
  /** Shapes it picks: what wears a shape of a name wears the one picked, as with every trait. */
  shapes?: ShapeTrait[];
  /** How its jacklings see; without one, they see nothing. */
  sight?: Sight;
  /** What moves its story, for viewers: verbs its phases offer, and effects it has. */
  highlights?: (Verb | Effect)[];
  /** Without: one role, `jackling`, whose jacklings know their prompt. */
  roles?: Record<string, RoleOf>;
  jackling?: Omit<BodyThing, 'abilities'>;
  /** What its jacklings can do, where it is not as usual: how far they see, hear, reach, jump … A role may say it otherwise for its own. */
  abilities?: Able;
  /** The stage's own thing: its look, and its events. `appears`: its world is built. */
  look?: StageLook;
  on?: Events;
  /** How the scene came out. Without: why its last phase ended. */
  outcome?(stage: Stage): string;
  /** Each jackling is told its name with its brief, and knows the names of the others it meets. Without, it is told no name, and knows none: the names are for viewers alone. */
  tellsNames?: true;
}

/** What a scene's world is built from, by its settings. */
export interface Built {
  things: Map<string, { what: ThingTrait['what']; thing: Thing }>;
  jackling: BodyThing;
  abilities?: Able;
  stage: Thing;
  sight?: Sight;
  effects: Set<string>;
  phases: PhaseOf[];
  roles: Record<string, RoleOf>;
  settings: Settings;
  about: string;
  outcome?(stage: Stage): string;
  tellsNames?: true;
}

interface Cut {
  /** The shapes it has, by their names: what wears a shape of a name wears this one. */
  shapes: Map<string, ShapeTrait>;
  things: Built['things'];
  jackling: BodyThing;
  stage: StageLook;
  verbs: Verb[];
  /** The tools of its hosts, by their names. */
  hostTools: Record<string, HostTool>;
  effects: Effect[];
  highlights: (Verb | Effect)[];
}

/** The looks of a stage, cut out of its things, verbs and effects, with the shapes they wear: by their names, those the stage has. */
function looksOf({ shapes, things, jackling, stage, verbs, hostTools, effects, highlights }: Cut): Looks {
  const worn: Record<string, Shape> = {};
  const wear = (shape: ShapeTrait | undefined): string | undefined => {
    if (!shape) return undefined;
    worn[shape.name] = shapes.get(shape.name)!.shape;
    return shape.name;
  };
  const cutLook = <L extends Look>(look: LookOf<L> | undefined): L => {
    const { shape, states, ...rest } = look ?? {} as LookOf<L>, name = wear(shape);
    return { ...rest, ...name && { shape: name }, ...states && { states: states.map(({ shape: worn, ...state }) => ({ ...state, ...worn && { shape: wear(worn) } })) } } as unknown as L;
  };
  const highlighted = new Set(highlights.map(traitKey));
  const looks: Looks = { shapes: worn, stage, blocks: {}, items: {}, growths: {}, creatures: {}, jackling: cutLook(jackling.look), mark: { writing: 'text' }, acts: {}, effects: {},
                        highlights: { acts: verbs.filter(one => highlighted.has(traitKey(one))).map(one => one.name), effects: effects.filter(one => highlighted.has(traitKey(one))).map(one => one.name) } };
  for (const [name, { what, thing }] of things) {
    if (!thing.look) continue;
    const look = cutLook(thing.look);
    if (what === BLOCK) looks.blocks[name] = { ...thing.liquid && { surface: 'water' as const }, ...look };
    else looks[SECTIONS[what]][name] = look;
  }
  for (const { name, look } of verbs) {
    if (!look) continue;
    const { holds, ...rest } = look, held = wear(holds);
    looks.acts[name] = { ...rest, ...held && { holds: held } } satisfies ActLook;
  }
  for (const [name, { look }] of Object.entries(hostTools)) if (look) looks.acts[name] = look;
  for (const { name, look } of effects) looks.effects[name] = look;
  const { wrong } = checkedLooks(looks);
  if (wrong.length) throw new Error(`The looks of this stage are not right. ${wrong.join(' ')}`);
  return looks;
}

const roleOf = ({ title, least, most, usual, icon }: RoleOf): Role => ({ title, least, most, ...usual !== undefined && { usual }, ...icon !== undefined && { icon } });

/** A phase as whoever runs the scene reads it. */
function declared({ phases, ...phase }: PhaseOf): Phase {
  const { phases: _, ...marked } = markOf(phase);
  return { ...marked, ...phase.starts && { starts: true }, verbs: phase.verbs.map(verb => verb.name), ...phase.notNow && { notNow: phase.notNow }, ...phases && { phases: phases.map(declared) } };
}

export const optionOf = <Value>(option: Option<Value>, chosen: Record<string, any>): Value =>
  (typeof option === 'function' ? (option as (chosen: Record<string, any>) => Value)(chosen) : option);

/** Whether its places are told by where they are on the map: as its sight says. */
export const locatedOf = (sight: Sight | undefined, chosen: Record<string, any>): boolean => !!sight && optionOf(sight.located, chosen);

const ofKind = <Kind extends Trait['kind']>(traits: readonly Trait[], kind: Kind): Extract<Trait, { kind: Kind }>[] =>
  traits.filter((one): one is Extract<Trait, { kind: Kind }> => one.kind === kind);

export function defineStage<const S extends Settings>(definition: Definition<S>): ExportedStage<S> {
  const unsaid = cardProblem({ ...definition, teaser: definition.teaser ?? '' });
  if (unsaid) throw new Error(unsaid);
  const roles: Record<string, RoleOf> = definition.roles ?? ROLES;
  for (const [name, { least, most, usual = least }] of Object.entries(roles))
    if (!(0 <= least && least <= usual && usual <= most)) throw new Error(`The role "${name}" is played by ${least} to ${most}, usually ${usual}: it takes 0 ≤ least ≤ usual ≤ most.`);
  const { usual: usualMinutes, least } = definition.minutes;
  if (!(Number.isInteger(least) && least >= 1 && Number.isInteger(usualMinutes) && usualMinutes >= least))
    throw new Error(`A scene runs ${least} minutes at the least, usually ${usualMinutes}: both are whole numbers, 1 ≤ least ≤ usual.`);
  const highlights = definition.highlights ?? [];
  /** By these settings and minutes: its phases, the verbs they offer, and the traits it has, those it picks and what they bring. */
  const madeOf = (chosen: Record<string, any>, minutes = usualMinutes) => {
    const phases = definition.phases(chosen as Chosen<S>, minutes), kinds = allPhases(phases).map(phase => phase.kind);
    const twice = kinds.find((kind, at) => kinds.indexOf(kind) !== at);
    if (twice !== undefined) throw new Error(`Two phases are of the kind "${twice}": a phase is named by its kind.`);
    const verbs = [...new Set(allPhases(phases).flatMap(phase => phase.verbs))];
    const traits = gathered([...verbs, ...allPhases(phases).flatMap(phase => phase.trait ?? []), ...definition.things ?? [], ...definition.effects ?? [], ...definition.shapes ?? [], ...definition.sight ? [definition.sight] : [], ...worn(definition.jackling?.look)]);
    const stage = stageOf(traits, { look: definition.look, on: definition.on });
    const built: Built = {
      things: new Map(ofKind(traits, 'thing').map((one): [string, { what: ThingTrait['what']; thing: Thing }] => [one.name, { what: one.what, thing: one }])),
      jackling: jacklingOf(traits, definition.jackling ?? {}), stage: { on: stage.on },
      ...definition.abilities && { abilities: definition.abilities },
      ...definition.sight && { sight: definition.sight }, effects: new Set(ofKind(traits, 'effect').map(one => one.name)),
      phases, roles, settings: definition.settings, about: definition.about, ...definition.outcome && { outcome: definition.outcome }, ...definition.tellsNames && { tellsNames: true },
    };
    for (const able of [definition.abilities, ...Object.values(roles).map(role => role.abilities), ...ofKind(traits, 'thing').map(one => one.abilities)]) abilitiesOf(option => optionOf(option, chosen), able);
    const unhosted = allPhases(phases).find(phase => phase.host && definition.settings[phase.host.setting]?.type !== 'ai');
    if (unhosted) throw new Error(`The phase "${unhosted.kind}" has its host from "${unhosted.host!.setting}", which is no AI setting of this stage.`);
    const hostTools = Object.fromEntries(allPhases(phases).flatMap(phase => Object.entries(phase.host?.tools ?? {})));
    const clash = Object.keys(hostTools).find(name => verbs.some(verb => verb.name === name));
    if (clash !== undefined) throw new Error(`A host's tool and a verb are both called "${clash}": a tool is named by its name.`);
    return { built, verbs, traits, hostTools, look: stage.look };
  };
  const usually = madeOf(usual(definition.settings)), offeredKeys = new Set(usually.verbs.map(traitKey)), effectKeys = new Set(ofKind(usually.traits, 'effect').map(traitKey));
  for (const one of highlights)
    if (!(one.kind === 'verb' ? offeredKeys : effectKeys).has(traitKey(one)))
      throw new Error(one.kind === 'verb' ? `The highlight "${one.name}" is no verb a phase offers with the usual settings.` : `The highlight "${one.name}" is no effect of this stage.`);
  const looks = (chosen: Record<string, any>) => {
    const { built, verbs, traits, hostTools, look } = madeOf(chosen);
    return looksOf({ shapes: new Map(ofKind(traits, 'shape').map(one => [one.name, one])), things: built.things, jackling: built.jackling, stage: look, verbs, hostTools, effects: ofKind(traits, 'effect'), highlights });
  };
  const toolsOf = ({ built, verbs }: ReturnType<typeof madeOf>, chosen: Record<string, any>) => offered(verbs, built, placesOf(locatedOf(built.sight, chosen)));
  return {
    ...textOf(definition),
    teaser: definition.teaser,
    rules: definition.rules,
    ends: definition.ends,
    ...definition.wins !== undefined && { wins: definition.wins },
    settings: definition.settings,
    minutes: definition.minutes,
    traits: usually.traits,
    looks,
    roles: Object.fromEntries(Object.entries(roles).map(([name, role]) => [name, roleOf(role)])),
    phases: (chosen, minutes) => madeOf(chosen, minutes).built.phases.map(declared),
    verbs: chosen => Object.fromEntries(Object.entries(toolsOf(madeOf(chosen), chosen)).map(([name, { tool: { args: _, ...about }, on }]) => [name, { ...about, ...on && { on } }])),
    create(chosen, host: Host) {
      const made = madeOf(chosen, host.minutes);
      return new Running(made.built, chosen, host, toolsOf(made, chosen));
    },
  };
}
