// A block world as whoever runs the scene asks of it: jacklings act in it, and it says what they sense.

import type { ActAnswer, Arg, Briefing, Host, Scenery, Phase, Run, Stage, Tool } from '@jacklings/host';
import { phasePlace, type Ending } from '@jacklings/record';
import { ABILITIES, isAbility, type Ability } from './abilities.ts';
import type { Built, RoleOf } from './define.ts';
import type { Jackling, Text, VerbArgs } from './sdk.ts';
import type { Offered } from './tools.ts';
import { World, type Piece } from './world.ts';

export class Running implements Stage {
  readonly world: World;
  private readonly offered: Record<string, Offered>;
  private readonly toolset: Record<string, Tool<VerbArgs>>;
  private readonly roles: Record<string, RoleOf>;
  private readonly tellsNames: boolean;
  private readonly sensed = new Map<Piece, string>();

  constructor(built: Built, chosen: Record<string, any>, host: Host, offered: Record<string, Offered>) {
    this.world = new World(built, chosen, host, Math.floor(host.random() * 2 ** 31));
    this.offered = offered;
    this.toolset = Object.fromEntries(Object.entries(offered).map(([name, { tool }]) => [name, tool]));
    this.roles = built.roles;
    this.tellsNames = !!built.tellsNames;
    const { world } = this;
    world.moment(() => {
      world.fire(world.stagePiece, 'appears');
      world.settle();
    });
  }

  scenery(): Scenery {
    return this.world.scenery();
  }

  private text(text: Text | undefined, body: Piece | undefined): string {
    if (text === undefined || !body) return '';
    return typeof text === 'string' ? text : this.world.moment(() => text(this.world, body as unknown as Jackling));
  }

  briefing(who: number): Briefing {
    const body = this.world.bodyOf(who), role = body && this.roles[body.hosted!.role];
    this.sensed.delete(body!);
    const own = this.tellsNames ? body?.name : undefined, named = own === undefined ? '' : `You are called ${own}.`;
    return { knows: [this.text(role?.knows, body), body?.hosted?.prompt ?? ''].filter(Boolean).join('\n\n'), brief: [this.text(role?.brief, body), named].filter(Boolean).join(' ') };
  }

  opening(who: number): string {
    return this.text(this.world.current?.opening, this.world.bodyOf(who));
  }

  senses(who: number): string {
    const body = this.world.bodyOf(who);
    if (!body) return '';
    const told = this.world.moment(() => this.world.view(body));
    if (this.sensed.get(body) === told) return 'Nothing around you has changed.';
    this.sensed.set(body, told);
    return told;
  }

  tools(who: number): Record<string, Tool> {
    const host = this.world.hosts.get(who);
    return host ? Object.fromEntries(Object.entries(host.tools).map(([name, { about, args }]) => [name, { about, args }])) : this.toolsOf(this.world.bodyOf(who));
  }

  /** Its tools, with its own numbers in what they say and ask for; none that asks for a number it has none for. */
  private toolsOf(body: Piece | undefined): Record<string, Tool> {
    const able = body ?? ABILITIES;
    const said = (about: string) => about.replace(/\{(\w+)(?: ([+-]) (\d+))?\}/g, (whole, name: string, sign?: string, by = '0') => (isAbility(name) ? String(able[name] + (sign === '-' ? -by : +by)) : whole));
    const limit = (one: number | Ability | undefined) => (typeof one === 'string' ? able[one] : one);
    const asked = (arg: Arg<number | Ability>): Arg => ({
      ...arg, ...arg.about && { about: said(arg.about) },
      ...arg.type === 'number' && { min: limit(arg.min), max: limit(arg.max) },
    } as Arg);
    const some = (arg: Arg) => arg.type !== 'number' || arg.optional || arg.min === undefined || arg.max === undefined || arg.min <= arg.max;
    return Object.fromEntries(Object.entries(this.toolset)
      .map(([name, tool]): [string, Tool] => [name, { ...tool, about: said(tool.about), args: Object.fromEntries(Object.entries(tool.args).map(([arg, one]) => [arg, asked(one)])) }])
      .filter(([, { args }]) => Object.values(args).every(some)));
  }

  act(who: number, name: string, args: Record<string, unknown>, line: number): ActAnswer | Promise<ActAnswer> {
    const { world } = this, host = world.hosts.get(who);
    if (host) return world.moment(() => (world.hostNow === who ? host.tools[name]!.does(world, args) : { told: 'That is over now.', refused: true }));
    return world.moment(() => this.acted(who, name, args, line));
  }

  private acted(who: number, name: string, args: Record<string, unknown>, line: number): ActAnswer | Promise<ActAnswer> {
    const { world } = this, body = world.bodyOf(who);
    if (!body) return { told: 'You are not in this world.', refused: true };
    world.acting = body;
    this.sensed.delete(body);
    world.saidNow.length = 0;
    world.viewed.delete(body);
    try {
      const before = world.news(body, false);
      const told = (answer: ActAnswer): ActAnswer => {
        if (!answer.refused) world.did(body, name);
        world.settled(body);
        const said = world.saidWith(answer.told);
        if (body.gone) return { ...answer, told: said };
        // What it saw change before it acted, it is told with the answer, unless the answer says what it sees; what its act changed, its answer says.
        const seen = world.viewed.has(body);
        world.news(body, true);
        return { ...answer, told: [said, ...!seen && before ? [before.told] : []].join('\n') };
      };
      const answer = this.offered[name]!.run(world, body, args);
      if (!('then' in answer)) return told(answer);
      world.acting = null;
      return answer.then(later => {
        let said: ActAnswer | undefined;
        world.because(line, () => {
          world.acting = body;
          try { said = told(later()); } finally { world.acting = null; }
        });
        return said!;
      });
    } finally {
      world.acting = null;
    }
  }

  begins(phase: Phase, why: string | undefined, run: Run): void {
    const { world } = this, own = phasePlace(world.phases, phase.kind)!.phase;
    world.moment(() => {
      world.runs(own, why, run);
      world.settled(null);
    });
  }

  starts(phase: Phase): boolean {
    const { world } = this;
    return !!world.holds(phasePlace(world.phases, phase.kind)!.phase.starts);
  }

  ends(_by: Ending, _why: string): void {
    const { world } = this;
    world.moment(() => {
      world.ending();
      world.settled(null);
    });
  }

  compacted(who: number): void {
    this.world.compacted(who);
  }

  /** The phase that runs hears it, and its `ends` may hold now. */
  quieted(): void {
    const { world } = this;
    world.moment(() => world.current?.quieted?.(world));
  }

  outcome(): string {
    const { world } = this;
    return world.moment(() => world.built.outcome?.(world) ?? '');
  }
}
