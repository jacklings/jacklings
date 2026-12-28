// What is kept is written whole: made beside its place, under a name that says which process makes it, and renamed into
// its place once it is all there. A crash, a kill or a power cut leaves what was there before, or what is new, never a
// half; what it leaves beside is told from what a process still makes, and cleared. Without the rest of the engine:
// whoever writes files that last imports `@jacklings/engine/files`.

import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, fchmodSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const RUN = randomBytes(4).toString('hex');
const MAKING = /\.jacklings-(\d+)-([0-9a-f]{8})-\d+$/;
const REPLACED = '.jacklings-replaced';
let count = 0;

/** A name for what this process makes, to be renamed or removed by it. */
export const making = (name: string): string => `${name}.jacklings-${process.pid}-${RUN}-${++count}`;

function runs(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Whether the process a name says makes it still runs: another with its number, as after a restart, is not it. */
function stillMade(name: string): boolean {
  const [, pid, run] = MAKING.exec(name) ?? [];
  return run === RUN || (!!pid && Number(pid) !== process.pid && runs(Number(pid)));
}

/** Clears a folder of what processes that are gone were making in it, and puts back what one was replacing. `ours`: the
 *  names looked at. What cannot be cleared stays for the next time. */
export function clearLeft(folder: string, ours = (name: string): boolean => MAKING.test(name)): void {
  for (const name of existsSync(folder) ? readdirSync(folder) : []) {
    const at = join(folder, name), place = name.endsWith(REPLACED) ? at.slice(0, -REPLACED.length) : null;
    try {
      if (place && !existsSync(place)) renameSync(at, place);
      else if (place || (ours(name) && !stillMade(name))) rmSync(at, { recursive: true, force: true });
    } catch {}
  }
}

/** On Windows what another program holds open, a virus scanner for one, cannot be renamed or replaced: it is tried again for about a second. */
const HELD = new Set(['EPERM', 'EACCES', 'EBUSY']), TRIES = 10, WAIT_MS = 20;

function moved(from: string, to: string): void {
  for (let tries = 1; ; tries++) {
    try {
      return renameSync(from, to);
    } catch (error) {
      if (tries === TRIES || !HELD.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, WAIT_MS * tries);
    }
  }
}

/** Makes what is at a place beside it, and moves it there once `make` is done. If that fails, what was there stays. */
function inPlace(place: string, make: (at: string) => void, move: (from: string, to: string) => void): void {
  mkdirSync(dirname(place), { recursive: true });
  clearLeft(dirname(place));
  const at = join(dirname(place), making(basename(place)));
  try {
    make(at);
    move(at, place);
  } catch (error) {
    rmSync(at, { recursive: true, force: true });
    throw error;
  }
}

/** Writes a file whole, with the folders it is in. A link there is replaced, not written through. `mode`: who may read
 *  it, else as before. */
export function writeWhole(path: string, data: string | Uint8Array, mode?: number): void {
  const as = mode ?? statSync(path, { throwIfNoEntry: false })?.mode;
  inPlace(path, at => {
    const handle = openSync(at, 'wx', as);
    try {
      if (as !== undefined) fchmodSync(handle, as & 0o777);
      writeFileSync(handle, data);
      fsyncSync(handle);
    } finally {
      closeSync(handle);
    }
  }, moved);
}

/** Makes a folder whole, in the place of one that is there: `fill` puts into the folder it is given all it is to hold. */
export function folderWhole(path: string, fill: (folder: string) => void): void {
  const before = `${path}${REPLACED}`;
  inPlace(path, at => {
    mkdirSync(at);
    fill(at);
  }, (from, to) => {
    if (!existsSync(to)) return moved(from, to);
    moved(to, before);
    try {
      moved(from, to);
    } catch (error) {
      moved(before, to);
      throw error;
    }
    rmSync(before, { recursive: true, force: true });
  });
}
