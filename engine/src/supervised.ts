// A program run with a supervisor of its own: a small Node.js process that starts it and holds a pipe to us. When the
// pipe ends, as we stop it or end ourselves, even killed, the supervisor ends its whole group: the program and all it
// started. On Windows there are no process groups: `taskkill /T` ends the tree.

import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';

export interface Supervised { child: ChildProcessByStdio<Writable, Readable, Readable>; stop(): void }

/** Runs as the supervisor, from its text alone: it names nothing from outside itself. */
function supervise(): void {
  const { spawn, spawnSync } = process.getBuiltinModule('node:child_process');
  const [shell, program, ...args] = process.argv.slice(1);
  delete process.env.ELECTRON_RUN_AS_NODE;
  const child = spawn(program!, args, { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, shell: shell === 'shell' })
    .on('error', error => {
      process.stderr.write(error.message);
      process.exitCode = 1;
      process.stdin.destroy();
    })
    .on('exit', code => process.exit(code ?? 1));
  const end = () => {
    if (process.platform === 'win32') spawnSync(`${process.env.SystemRoot}\\System32\\taskkill.exe`, ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true });
    else process.kill(-process.pid, 'SIGKILL');
    process.exit(1);
  };
  process.stdin.on('end', end).on('error', end).resume();
}

/** `shell`: the program is a line for the shell. */
export function supervised([program, ...args]: [string, ...string[]], { cwd, env, shell = false }: { cwd: string; env: NodeJS.ProcessEnv; shell?: boolean }): Supervised {
  const child = spawn(process.execPath, ['-e', `(${supervise})()`, '--', shell ? 'shell' : 'program', program, ...args],
    { cwd, env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'pipe', 'pipe'], detached: true, windowsHide: true });
  child.stdin.on('error', () => {});
  return { child, stop: () => child.stdin.end() };
}
