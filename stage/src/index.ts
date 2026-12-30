// The stage SDK. A stage is one file that imports from here and from the JackPacks whose traits it picks, and
// exports its stage by default: `export default defineStage({ … })`. A trait is made with `trait.verb()` and the like.

export { defineStage, type Definition, type HostOf, type HostTool, type PhaseOf, type RoleOf } from './define.ts';
export { trait, type Effect, type JacklingPart, type Maker, type Needs, type PhaseMaker, type PhaseTrait, type ShapeTrait, type Sight, type SightDefinition, type StagePart, type ThingDefinition, type ThingTrait, type Trait, type VerbDefinition } from './trait.ts';
export { ABILITIES, type Abilities, type Ability, type Able } from './abilities.ts';
export { ABOVE, BELOW, BESIDE, isBody, isJackling, withArticle } from './sdk.ts';
export { BLOCK_REACH, POSITION, REACH, WHERE, inReach, reachSaid } from './aim.ts';
export { inDisc } from './grid.ts';
export { allDid, quiet } from './phases.ts';
export { answer, leave, wait } from './builtin.ts';
export { BLOCK, CREATURE, GROWTH, ITEM, JACKLING, MARK, SIDES, STAGE, WAYS, cellKey, cellOf, sideOf, wayOf } from '@jacklings/record';
export { timeSaid } from './time.ts';

export type {
  ActAnswer, Acted, BlockThing, Body, BodyThing, Cell, Deed, Event, Events, Facts, Handle, Reserved, Settable, Happened, Jackling, Thing, Names, Need, Option, Perished, Place, Pointed, Pointing, Property, Route, Spot, Stage, Step, Target, Text, Timers, Verb, VerbArgs, VerbLook, Without,
} from './sdk.ts';
export type { Position, Side, Way } from '@jacklings/record';
export { MOST_NAME } from '@jacklings/host';
export type { Actor, Arg, Args, Chosen, Given, Setting, Settings, StageDefinition, StageText } from '@jacklings/host';
