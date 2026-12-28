// The live camera: films a scene that has no film playing, with a film's own shots. In the order they
// win: a throw; all the jacklings when many are busy; an act the stage highlights; who speaks or answers; slowly round them all.

import { highlighted, type Looks } from '@jacklings/looks';
import { BLOCK, JACKLING, heardOf, thingOf, type ThingState } from '@jacklings/record';
import { spoken } from '@jacklings/scene';
import type { Playback } from './playback.ts';
import type { Filming } from './stage/camera.ts';
import type { Present } from './staged.ts';

const LOOK = 6, TALK = 20, BUSY = 3, SHOULDERS = 12, THROW_AHEAD = 1.2;

interface Going {
  thrower?: { body: string; number: number };
  busy: number;
  doer?: { body: string; number: number };
  said?: number;
  speaker?: string;
  partner?: string;
  filming: string;
  held: number;
}

type Found = { key: string; shot: Filming };
type Name = 'throw' | 'wide' | 'act' | 'speech' | 'quiet';

interface Rule {
  name: Name;
  shot: (going: Going) => Found | undefined;
  hold: number;
  cut: boolean;
  interrupts?: true;
  gap?: number;
  yields?: Name[];
}

const RULES: readonly Rule[] = [
  { name: 'throw', hold: 5, cut: true, interrupts: true, gap: 20, yields: ['speech'],
    shot: ({ thrower }) => thrower && { key: `throw ${thrower.number}`, shot: { on: thrower.body, view: 'flight', close: true } } },
  { name: 'wide', hold: 5, cut: false,
    shot: ({ busy }) => (busy >= BUSY ? { key: 'wide', shot: { on: null, seconds: 20 } } : undefined) },
  { name: 'act', hold: 5, cut: true,
    shot: ({ doer, said }) => (doer && doer.number > (said ?? -1) ? { key: `act ${doer.body}`, shot: { on: doer.body, close: true, seconds: 20 } } : undefined) },
  { name: 'speech', hold: 5, cut: true,
    shot: ({ speaker, partner, filming, held }) => {
      if (speaker === undefined) return undefined;
      if (partner === undefined) return { key: `say ${speaker}`, shot: { on: speaker, seconds: 20 } };
      const pair = `talk ${[speaker, partner].sort().join(' ')}`;
      const shoulders = (filming === pair && held >= SHOULDERS) || filming.startsWith(`shoulder ${pair} `);
      return shoulders ? { key: `shoulder ${pair} ${speaker}`, shot: { on: partner, with: speaker, view: 'shoulder', seconds: 20 } }
                       : { key: pair, shot: { on: speaker, with: partner, seconds: 20 } };
    } },
  { name: 'quiet', hold: 2, cut: false,
    shot: () => ({ key: 'quiet', shot: { on: null, move: 'around', seconds: 60 } }) },
];

export interface Now {
  playback: Playback;
  looks: Looks;
  number: number;
  seconds: number;
  bodies: readonly Present[];
  things: ReadonlyMap<string, ThingState>;
  playing: boolean;
}

/** A thing thrown: what a jackling's act moves through the air, over time. A block that slides is not. */
function throwerOf({ playback, things }: Now, number: number): number | undefined {
  const line = playback.lines[number]!, act = line.type === 'change' && line.over && line.of !== undefined ? playback.lines[line.of] : undefined;
  if (line.type !== 'change' || act?.type !== 'act' || line.thing.what === JACKLING || !playback.sees(line)) return undefined;
  return line.thing.what !== BLOCK && thingOf(things, line.thing) ? act.who : undefined;
}

function going(now: Now, filming: string, held: number): Going {
  const { playback, looks, number, seconds, bodies, playing } = now, lines = playback.lines;
  const bodyOf = (who: number | undefined) => (who === undefined ? undefined : bodies.find(body => body.id === who && !body.dead)?.key);
  const busy = new Set<number>(), talkers: number[] = [];
  let act: { who: number; number: number } | undefined, say: { who: number; number: number } | undefined, heard: number[] = [];
  for (let at = number; at >= 0; at--) {
    const line = lines[at]!, lately = line.t >= seconds - LOOK;
    if (line.t < seconds - TALK) break;
    if (line.type !== 'act' || !playback.sees(line)) continue;
    const who = line.who;
    if (spoken(line, looks)) {
      if (!talkers.includes(who)) talkers.push(who);
      if (lately && !heard.length) heard = heardOf(lines, at).map(told => told.line.who);
      if (lately) { say ??= { who, number: at }; busy.add(who); }
    } else if (lately && highlighted(looks, line)) { act ??= { who, number: at }; busy.add(who); }
  }
  let thrower: Going['thrower'];
  for (let at = number + 1; playing && !thrower && at < lines.length && lines[at]!.t <= seconds + THROW_AHEAD; at++) {
    const body = bodyOf(throwerOf(now, at));
    if (body !== undefined) thrower = { body, number: at };
  }
  const speaker = bodyOf(say?.who), doer = bodyOf(act?.who);
  return { thrower, busy: busy.size, doer: doer === undefined ? undefined : { body: doer, number: act!.number }, said: say?.number, speaker,
           partner: speaker === undefined ? undefined : bodyOf(talkers.find(who => who !== say!.who) ?? heard.find(who => who !== say!.who)), filming, held };
}

export class LiveCamera {
  private onAir: (Found & { hold: number; since: number }) | null = null;
  private filmedAt = new Map<Name, number>();
  private side = 0;

  off(): void {
    this.onAir = null;
  }

  get along(): number | undefined {
    return this.onAir ? Math.min(1, (performance.now() - this.onAir.since) / 1000 / (this.onAir.shot.seconds ?? 20)) : undefined;
  }

  next(now: Now): Filming | undefined {
    if (this.onAir && !now.playing) return undefined;
    const time = performance.now(), held = this.onAir ? (time - this.onAir.since) / 1000 : Infinity;
    const seen = going(now, this.onAir?.key ?? '', held);
    const due = (rule: Rule) => Math.abs(now.seconds - (this.filmedAt.get(rule.name) ?? -Infinity)) >= (rule.gap ?? 0)
      && !rule.yields?.some(name => RULES.find(other => other.name === name)?.shot(seen));
    for (const rule of RULES) {
      const found = due(rule) ? rule.shot(seen) : undefined;
      if (!found) continue;
      if (found.key === this.onAir?.key || (this.onAir && held < this.onAir.hold && !rule.interrupts)) return undefined;
      this.onAir = { ...found, hold: rule.hold, since: time };
      this.filmedAt.set(rule.name, now.seconds);
      return rule.cut ? { ...found.shot, angle: this.side += 2.2 } : found.shot;
    }
    return undefined;
  }
}
