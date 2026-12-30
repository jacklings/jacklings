// What each jackling does at a moment: the icon of it, whether it talks, and what it does with its body. All of it from the lines of the moments before.

import { actOf, type Icon, type Looks, type Move } from '@jacklings/looks';
import { aloud } from '@jacklings/scene';
import type { Playback } from './playback.ts';

export interface Above {
  doing?: Icon;
  talks?: boolean;
  act?: { tool: string; number: number; t: number; holds?: string; moves?: Move };
}

const DOING_STAYS = 3, RESTS = 12;

/** `resting`: its icon stays for as long as it rests. `since`: nothing from before that second shows. */
export function aboveAt(playback: Playback, looks: Looks, number: number, seconds: number, resting: (who: number) => boolean, since = -Infinity): Map<number, Above> {
  const found = new Map<number, Above>(), before = new Set<number>(), last = new Set<number>();
  const of = (who: number) => found.get(who) ?? found.set(who, {}).get(who)!;
  for (let at = number; at >= 0; at--) {
    const line = playback.lines[at]!, part = playback.script[at]!, who = part.who;
    if (line.t < seconds - RESTS || line.t < since) break;
    if (who === undefined || !playback.sees(line)) continue;
    if (part.did === 'enters' || part.did === 'dies' || part.did === 'exits') before.add(who);
    if (before.has(who) || (line.type !== 'act' && line.type !== 'think' && line.type !== 'write')) continue;
    const lately = line.t >= seconds - DOING_STAYS;
    if (lately && aloud(line, looks)) of(who).talks = true;
    if (last.has(who)) continue;
    last.add(who);
    const shown = actOf(looks, line);
    if (line.type === 'act' && lately) of(who).act = { tool: line.tool, number: at, t: line.t, ...shown?.holds && { holds: shown.holds }, ...shown?.moves && playback.changed(at) && { moves: shown.moves } };
    if (shown?.icon !== undefined && shown.words === undefined && (lately || resting(who))) of(who).doing = shown.icon;
  }
  for (const [who, above] of found) if (!Object.keys(above).length) found.delete(who);
  return found;
}

/** The word of the last each jackling did, thought or wrote, since it entered. */
export function lastDoing(playback: Playback, number: number): Map<number, string> {
  const found = new Map<number, string>(), before = new Set<number>();
  for (let at = number; at >= 0; at--) {
    const part = playback.script[at]!, who = part.who;
    if (who === undefined || found.has(who) || before.has(who) || !playback.sees(playback.lines[at]!)) continue;
    if (part.did === 'does' || part.did === 'thinks' || part.did === 'writes') found.set(who, part.word ?? part.did);
    else if (part.did === 'enters') before.add(who);
  }
  return found;
}
