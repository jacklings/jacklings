// A mind for each jackling of a scene: an AI program's process that has the stage's tools and
// nothing else. It is briefed on waking, then told only what its senses tell it. Out of the world, it waits.

import type { Jackling } from '@jacklings/host';
import type { Ais } from './ais.ts';
import { COMPACT_AT, parted, type Mind } from './mind.ts';
import { neutralFolder } from './programs.ts';
import type { Briefing, Scene } from './scene.ts';

export interface Hearing {
  transcript?(line: string): void;
  trouble?(text: string): void;
}

export function populate(scene: Scene, ais: Ais, address: (who: number) => string, hearing: Hearing = {}): void {
  const alive = new Map<number, Mind>(), folder = neutralFolder();

  function wake(jackling: Jackling, { knows, brief }: Briefing, senses: string): void {
    const { id } = jackling, [kind, model] = parted(jackling.model), mind = ais.kinds[kind];
    if (!mind) return void hearing.trouble?.(`There is no mind "${kind}" (the model of jackling ${id} is "${jackling.model}").\n`);
    // What a process says that was replaced or ended already is not heard.
    const here = () => alive.get(id) === me;
    const me: Mind = mind.wake({
      model, knows, brief: [brief, senses].filter(Boolean).join('\n'), tools: address(id), folder,
      thinks: text => here() && scene.fromMind(id, 'think', text),
      writes: text => here() && scene.fromMind(id, 'write', text),
      stopped: () => here() && scene.stopped(id),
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
