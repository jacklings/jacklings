// Keeps the computer awake while a scene runs: a scene's time is the clock's, so asleep the
// jacklings would stand still while it goes on. With `caffeinate` on macOS; nothing elsewhere.

import { spawn, type ChildProcess } from 'node:child_process';
import type { Scene } from './scene.ts';

let keeping: ChildProcess | null = null;
const going = new Set<Scene>();

export function keepAwake(scene: Scene): void {
  if (process.platform !== 'darwin' || scene.ended) return;
  going.add(scene);
  scene.listeners.push({ ended() {
    going.delete(scene);
    if (!going.size) { keeping?.kill(); keeping = null; }
  } });
  // -i: no sleep for idling. -w: it ends when this process does.
  keeping ??= spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => { keeping = null; });
}
