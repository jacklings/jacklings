// The one way a program of this computer is found by its name, as a shell finds it: in the folders of the PATH, on
// Windows with the endings of PATHEXT. No shell is needed to start what is found: of a batch file that npm (or pnpm, or
// yarn) made for a program, `claude.cmd`, it is the file that one starts. No other batch file is ever run: only a shell runs
// one, and reads what it is given, an AI's words too, as commands.

import { accessSync, closeSync, constants, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const WINDOWS = process.platform === 'win32';

/** The program `node`, found on the PATH, never through a shell. */
export const NODE = WINDOWS ? 'node.exe' : 'node';

/** What starts a program, and what it is given first. */
export type Argv = [string, ...string[]];

/** Starts a file of an npm package as npm decides: with a #! line it is a script for the computer's `node`, else a program of its own. */
export function argvOf(file: string): Argv {
  const head = Buffer.alloc(2), handle = openSync(file, 'r');
  try { return readSync(handle, head, 0, 2, 0) === 2 && head.toString() === '#!' ? [NODE, file] : [file]; } finally { closeSync(handle); }
}

const BATCH = /\.(cmd|bat)$/i;
/** The endings of what can be started so, in Windows' own order. */
const ENDINGS = ['.com', '.exe', '.bat', '.cmd'];

/** A value of an environment, whose names have no case on Windows; of several, the one a program started with it gets. */
const valueOf = (env: NodeJS.ProcessEnv, name: string, windows: boolean): string | undefined =>
  env[windows ? Object.keys(env).sort().find(key => key.toUpperCase() === name) ?? name : name];

function starts(file: string, windows: boolean): boolean {
  try {
    if (!windows) accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

/** The file a batch file starts with all it is given, `"%dp0%\node_modules\…\cli.js" %*`, as npm writes it; null: it is another kind. */
export function startedBy(batch: string): string | null {
  const [, path] = [...readFileSync(batch, 'utf8').matchAll(/"%(?:~dp0|dp0%)\\?([^"%\r\n]+)"[ \t]+%\*/g)].at(-1) ?? [];
  return path ? join(dirname(batch), ...path.split('\\')) : null;
}

/** How a program called by its name starts; null where the PATH has none. */
export function programOn(name: string, env: NodeJS.ProcessEnv = process.env, windows = WINDOWS): Argv | null {
  const known = valueOf(env, 'PATHEXT', windows)?.toLowerCase().split(';').filter(ending => ENDINGS.includes(ending));
  const names = windows ? [...ENDINGS.some(ending => name.toLowerCase().endsWith(ending)) ? [name] : [], ...(known?.length ? known : ENDINGS).map(ending => name + ending)] : [name];
  for (const folder of (valueOf(env, 'PATH', windows) ?? '').split(windows ? ';' : ':').map(one => (windows ? one.replaceAll('"', '') : one)).filter(Boolean)) {
    for (const one of names) {
      const file = join(folder, one);
      if (!starts(file, windows)) continue;
      if (!windows || !BATCH.test(file)) return [file];
      const program = startedBy(file);
      if (program && starts(program, windows)) return argvOf(program);
    }
  }
  return null;
}
