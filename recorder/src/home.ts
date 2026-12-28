// The home folder: everything the recorder keeps is in it. `~/.jacklings`, or what JACKLINGS_HOME says.

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { writeWhole } from '@jacklings/engine';

export interface Home {
  folder: string;
  ais: string;
  scenes: string;
  /** The files of installed stages and lenses, `<author>/<name>.jackstage` or `.jacklens`. */
  installed: string;
  /** The token for the local API, readable only by its owner. */
  token: string;
  /** The token for the platform, readable only by its owner, with the platform's address: `{ address, token }`. */
  platformToken: string;
  /** Where the recorder serving this home listens, while it does: `{ port, pid, run }`. */
  serving: string;
  /** There once the starter set was installed from the platform, at a first start: `{ at }`. */
  starterSet: string;
}

export function homeAt(folder = process.env.JACKLINGS_HOME || join(homedir(), '.jacklings')): Home {
  const library = join(folder, 'library');
  return {
    folder, ais: join(folder, 'ais'), scenes: join(folder, 'scenes'),
    installed: join(library, 'installed'),
    token: join(folder, 'token'), platformToken: join(folder, 'platform-token.json'), serving: join(folder, 'serving.json'),
    starterSet: join(library, 'starter-set.json'),
  };
}

export function readJson<Kept>(path: string): Kept | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Kept;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export function writeJson(path: string, value: unknown): void {
  writeWhole(path, JSON.stringify(value, null, 2));
}
