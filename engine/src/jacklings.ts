// A mind for each jackling of a scene: an AI program's process that has the stage's tools and
// nothing else. It is briefed on waking, then told only what its senses tell it. Out of the world, it waits.
// An AI whose program reports an error it does not get over, or that does not play from the start, ends the scene, in its own words.

import type { Jackling } from '@jacklings/host';
import { cut } from '@jacklings/scene';
import type { Ais } from './ais.ts';
import { COMPACT_AT, parted, type Mind } from './mind.ts';
import { neutralFolder } from './programs.ts';
import type { Briefing, Scene } from './scene.ts';

export interface Hearing {
  transcript?(line: string): void;
  trouble?(text: string): void;
}

/** So many turns that only write the same, before it ever used a tool, are of an AI that does not play. Of those that do, hardly one writes the same even
 *  twice before its first act; and these turns take from some seconds to half a minute, as rests between turns grow. */
const SAME_TURNS = 4;
const MOST_QUOTED = 400;

/** What it wrote, but for what counts down in it. */
const alike = (text: string): string => text.replace(/\d+/g, '#');
/** Without the sign it may begin with, as "⚠". */
const quoted = (text: string): string => `“${cut(text.replace(/^[^\p{L}\p{N}]+/u, '').trim(), MOST_QUOTED)}”`;

/** Hears a mind's turns: `turned` says, at the end of one, whether it wrote the same and nothing else for SAME_TURNS of them. A thought is one of its own. */
function turns() {
  let wrote: string[] = [], thought = false, before = '', same = 0;
  return {
    thinks() { thought = true; },
    writes(text: string) { wrote.push(text); },
    turned(): string | null {
      const text = wrote.join('\n'), now = thought ? '' : alike(text);
      same = !now ? 0 : now === before ? same + 1 : 1;
      before = now;
      wrote = [];
      thought = false;
      return same >= SAME_TURNS ? text : null;
    },
  };
}

export function populate(scene: Scene, ais: Ais, address: (who: number) => string, hearing: Hearing = {}): void {
  const alive = new Map<number, Mind>(), folder = neutralFolder();

  function wake(jackling: Jackling, { knows, brief }: Briefing, senses: string): void {
    const { id } = jackling, [kind, model] = parted(jackling.model), mind = ais.kinds[kind];
    const cannot = (how: string) => scene.cannotPlay(id, mind?.title ?? kind, how);
    if (!mind) {
      hearing.trouble?.(`There is no mind "${kind}" (the model of jackling ${id} is "${jackling.model}").\n`);
      return cannot('There is no such AI here.');
    }
    const heard = turns();
    // What a process says that was replaced or ended already is not heard.
    const here = () => alive.get(id) === me;
    const me: Mind = mind.wake({
      model, knows, brief: [brief, senses].filter(Boolean).join('\n'), tools: address(id), folder,
      thinks(text) {
        if (!here()) return;
        heard.thinks();
        scene.fromMind(id, 'think', text);
      },
      writes(text) {
        if (!here()) return;
        heard.writes(text);
        scene.fromMind(id, 'write', text);
      },
      stopped() {
        if (!here()) return;
        const text = heard.turned();
        if (text && scene.starts(id)) cannot(`It answered: ${quoted(text)}`);
        scene.stopped(id);
      },
      broke: why => here() && cannot(`Its error: ${quoted(why)}`),
      transcript: line => here() && hearing.transcript?.(`{"who":${id},"line":${line}}\n`),
      failed: text => hearing.trouble?.(text),
      used: usage => here() && scene.used(id, usage),
      compactAt: COMPACT_AT[scene.params.saving], compacted: before => here() && scene.compacted(id, before),
    });
    alive.set(id, me);
  }

  scene.listeners.push({
    woke: wake,
    told(jackling, text) {
      alive.get(jackling.id)?.tell(text);
    },
    ended() {
      for (const mind of alive.values()) mind.end();
      alive.clear();
    },
  });
}
