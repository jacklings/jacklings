// Finds, runs and installs the AI programs (Claude Code, Codex, pi, Antigravity): the person's own,
// or installed into a folder the caller names, from npm or as the maker's binary. No admin rights needed.

import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { argvOf, programOn, WINDOWS, type Argv } from './found.ts';
import { npm } from './node.ts';
import { envForOthers } from './secrets.ts';

/** How a terminal starts a program: `argv` as it runs. */
export interface Terminal { argv: string[] }

/** What a program run is given besides its arguments: its input, and what it gets besides `envForOthers()`. */
export interface RunWith { input?: string; env?: Record<string, string> }

export interface Programs {
  folder: string;
  /** `options.env`: what the program gets besides `envForOthers()`. */
  start(name: string, args: string[], options: SpawnOptions): ChildProcess;
  run(name: string, args: string[], more?: RunWith): Promise<{ code: number | null; out: string }>;
  /** Ours by its whole path, the person's own by its name. */
  terminal(name: string): Terminal;
  /** The last line of `<name> --version`, or null if it is not there. */
  version(name: string): Promise<string | null>;
  /** With the computer's own npm: Node.js is needed (node.ts), else what npm said when it did not start is thrown. */
  install(npmPackage: string): Promise<void>;
  /** Installs a maker's binary, or a .tar.gz with one in it, as `name`: only if it is what `sha512` says. */
  place(name: string, url: string, sha512: string): Promise<void>;
}

let neutral: string | undefined;
/** The folder AIs run in: empty, its name says nothing, and new with each start of ours, for its owner alone. AI
 *  programs take instructions, agents and commands to run from files in it, so nobody else may put any there. */
export function neutralFolder(): string {
  if (!neutral || !existsSync(neutral)) {
    const made = neutral = mkdtempSync(join(tmpdir(), 'w-'));
    process.once('exit', () => rmSync(made, { recursive: true, force: true }));
  }
  return neutral;
}

export function programsIn(folder: string): Programs {
  const tools = join(folder, 'tools'), placedIn = join(tools, 'bin');
  const placed = (name: string) => join(placedIn, WINDOWS ? `${name}.exe` : name);
  const read = (path: string) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);

  const own = (name: string): string | null => {
    for (const npmPackage of Object.keys(read(join(tools, 'package.json'))?.dependencies ?? {})) {
      const { bin } = read(join(tools, 'node_modules', npmPackage, 'package.json')) ?? {};
      // As npm names them: a lone bin by the package's name without its scope.
      const file = typeof bin === 'string' ? (npmPackage.split('/').at(-1) === name ? bin : undefined) : bin?.[name];
      if (file) return join(tools, 'node_modules', npmPackage, file);
    }
    return null;
  };
  /** The placed binary, else the npm program; null: the person's own. */
  const ours = (name: string): string | null => (existsSync(placed(name)) ? placed(name) : own(name));

  const start: Programs['start'] = (name, args, given) => {
    const env = envForOthers(given.env), file = ours(name), [program, ...before]: Argv = file ? argvOf(file) : programOn(name, env) ?? [name];
    const child = spawn(program, [...before, ...args], { ...given, env, windowsHide: true });
    // One may be gone, or have closed its input, before what is written to it arrives: how it ended is said by its exit.
    child.stdin?.on('error', () => {});
    return child;
  };

  const collected = (child: ChildProcess) => new Promise<{ code: number | null; out: string }>(resolve => {
    let out = '';
    child.stdout!.on('data', chunk => out += chunk);
    child.stderr!.on('data', chunk => out += chunk);
    child.on('error', error => resolve({ code: null, out: out || String(error) }));
    child.on('close', code => resolve({ code, out }));
  });

  const run: Programs['run'] = (name, args, { input, env }: RunWith = {}) => {
    const child = start(name, args, { stdio: ['pipe', 'pipe', 'pipe'], env });
    const done = collected(child);
    child.stdin!.end(input ?? '');
    return done;
  };

  return {
    folder, start, run,
    terminal(name) {
      const file = ours(name);
      return { argv: file ? argvOf(file) : [name] };
    },

    async version(name) {
      const { code, out } = await run(name, ['--version']);
      return code === 0 ? out.trim().split('\n').at(-1)!.trim() : null;
    },

    async install(npmPackage) {
      mkdirSync(tools, { recursive: true });
      await npm(tools, ['install', '--prefix', tools, '--no-fund', '--no-audit', `${npmPackage}@latest`])
        .catch((error: Error) => { throw new Error(`Installing ${npmPackage} did not work.\n${error.message.slice(-2000)}`); });
    },

    async place(name, url, sha512) {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(`${name} could not be fetched (${answer.status}).`);
      const bytes = Buffer.from(await answer.arrayBuffer());
      if (createHash('sha512').update(bytes).digest('hex') !== sha512.toLowerCase()) throw new Error(`${name} was not what it should be: it was not installed.`);
      mkdirSync(placedIn, { recursive: true });
      const fresh = mkdtempSync(join(placedIn, '.new-'));
      try {
        let program = join(fresh, name);
        if (url.endsWith('.tar.gz') || url.endsWith('.tgz')) {
          writeFileSync(join(fresh, 'packed.tar.gz'), bytes);
          const unpacked = await new Promise<number | null>(resolve => spawn('tar', ['-xzf', 'packed.tar.gz'], { cwd: fresh, stdio: 'ignore', windowsHide: true })
            .on('error', () => resolve(null)).on('close', resolve));
          if (unpacked !== 0) throw new Error(`${name} could not be unpacked.`);
          rmSync(join(fresh, 'packed.tar.gz'));
          const files = readdirSync(fresh, { recursive: true, encoding: 'utf8' }).map(file => join(fresh, file)).filter(file => statSync(file).isFile());
          if (files.length !== 1) throw new Error(`${name} was not packed as it should be.`);
          program = files[0]!;
        } else {
          writeFileSync(program, bytes);
        }
        chmodSync(program, 0o755);
        renameSync(program, placed(name));
      } finally {
        rmSync(fresh, { recursive: true, force: true });
      }
    },
  };
}
