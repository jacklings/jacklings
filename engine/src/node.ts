// Node.js of this computer, which building stages needs (a project's npm install, an AI program from npm):
// whether it is there and new enough, its official installer run, and npm run with it. Node and npm are
// found on the PATH this process was started with, and nowhere else.

import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { NODE, WINDOWS } from './found.ts';
import { envForOthers } from './secrets.ts';
import { supervised } from './supervised.ts';
import about from '../package.json' with { type: 'json' };

const NODE_SITE = 'https://nodejs.org';
const DIST = `${NODE_SITE}/dist`;
const RELEASE = /^v\d+\.\d+\.\d+$/;
const ASKED_FOR = 30_000, FETCHED_FOR = 15 * 60_000;
/** The folders installers are fetched into, in the computer's temporary folder. */
const FETCHED_INTO = 'jacklings-node-';

/** The oldest Node.js that builds stages: what the engine's package.json asks for, `>=<version>`. */
export const LEAST_NODE: string = /^>=\s*(\d+(?:\.\d+){0,2})$/.exec(about.engines.node)?.[1]
  ?? (() => { throw new Error(`engines.node of @jacklings/engine is not ">=<version>": ${about.engines.node}`); })();

const parts = (version: string): number[] | null => (/^v?\d+(\.\d+){0,2}$/.test(version) ? version.replace(/^v/, '').split('.').map(Number) : null);

/** Whether a version, `v24.1.0` or `24.1.0`, is `least` or newer; what is no version is not. */
export function enough(version: string, least = LEAST_NODE): boolean {
  const have = parts(version), need = parts(least)!;
  if (!have) return false;
  for (let i = 0; i < need.length; i++) if ((have[i] ?? 0) !== need[i]) return (have[i] ?? 0) > need[i]!;
  return true;
}

/** `version` as `node --version` says it; `enough`: it is `least` or newer; `installs`: its official installer runs
 *  here, else Node.js is had from `site`. */
export interface NodeState { there: boolean; version?: string; enough: boolean; least: string; installs: boolean; site: string }

export interface NodeSetup {
  state(): Promise<NodeState>;
  /** Runs the official installer of the newest LTS until it closes: checked against its release's SHA-256 sums, and marked
   *  as downloaded, so that the computer checks its signature and asks the person for their password. Whether it was
   *  installed or the person cancelled, `state()` tells, once the PATH is read again. One runs at a time: asked again
   *  meanwhile, it answers when that one does. */
  install(): Promise<void>;
}

/** Starts a program and resolves with its exit code once it ends. */
type Run = (argv: [string, ...string[]]) => Promise<number | null>;

/** `mark`: marks a file as downloaded from `from`, as a browser does. `argv`: runs the installer until it closes. */
interface Installer { file(version: string, arch: string): string; mark(file: string, from: string, run: Run): Promise<void>; argv(file: string): [string, ...string[]] }

const INSTALLERS: Partial<Record<NodeJS.Platform, Installer>> = {
  darwin: {
    file: version => `node-${version}.pkg`,
    async mark(file, _, run) {
      const code = await run(['/usr/bin/xattr', '-w', 'com.apple.quarantine', `0081;${Math.floor(Date.now() / 1000).toString(16)};Jacklings;`, file]);
      if (code !== 0) throw new Error('The Node.js installer could not be marked as downloaded: it was not opened.');
    },
    argv: file => ['/usr/bin/open', '-W', file],
  },
  win32: {
    file: (version, arch) => `node-${version}-${arch}.msi`,
    mark: async (file, from) => writeFileSync(`${file}:Zone.Identifier`, `[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=${from}\r\n`),
    argv(file) {
      if (!process.env.SystemRoot) throw new Error('Windows names no SystemRoot: the Node.js installer was not opened.');
      return [join(process.env.SystemRoot, 'System32', 'msiexec.exe'), '/i', file];
    },
  },
};

const ran: Run = ([program, ...args]) => new Promise((ended, failed) =>
  spawn(program, args, { stdio: 'ignore', env: envForOthers() }).once('error', failed).once('close', ended));

export interface NodeWorld {
  fetch: typeof fetch;
  run: Run;
  platform: NodeJS.Platform;
  arch: string;
}

export function nodeOf({ fetch = globalThis.fetch, run = ran, platform = process.platform, arch = process.arch }: Partial<NodeWorld> = {}): NodeSetup {
  const installer = INSTALLERS[platform];
  let installing: Promise<void> | undefined;

  const fetched = async (url: string, most: number): Promise<Response> => {
    const answer = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(most) });
    if (!answer.ok || !answer.body) throw new Error(`${url} could not be fetched (${answer.status}).`);
    return answer;
  };

  const installed = async (how: Installer): Promise<void> => {
    for (const left of readdirSync(tmpdir()).filter(name => name.startsWith(FETCHED_INTO))) rmSync(join(tmpdir(), left), { recursive: true, force: true });
    const releases = await (await fetched(`${DIST}/index.json`, ASKED_FOR)).json() as { version: string; lts: string | false }[];
    const lts = releases.find(release => release.lts)?.version;
    if (!lts || !RELEASE.test(lts)) throw new Error(`${NODE_SITE} names no LTS release.`);
    if (!enough(lts)) throw new Error(`The newest LTS of Node.js, ${lts}, is older than Jacklings needs (${LEAST_NODE}).`);
    const file = how.file(lts, arch), from = `${DIST}/${lts}/${file}`;
    const sums = await (await fetched(`${DIST}/${lts}/SHASUMS256.txt`, ASKED_FOR)).text();
    const sum = sums.split('\n').map(line => line.trim().split(/\s+/)).find(([, name]) => name === file)?.[0];
    if (!sum) throw new Error(`Node.js ${lts} has no installer for this computer (${file}): get it from ${NODE_SITE}.`);
    const folder = mkdtempSync(join(tmpdir(), FETCHED_INTO)), kept = join(folder, file), hash = createHash('sha256');
    try {
      const reader = (await fetched(from, FETCHED_FOR)).body!.getReader();
      await pipeline(async function* () {
        for (let read = await reader.read(); !read.done; read = await reader.read()) {
          hash.update(read.value);
          yield read.value;
        }
      }, createWriteStream(kept));
      if (hash.digest('hex') !== sum.toLowerCase()) throw new Error('The Node.js installer was not what it should be: it was not opened.');
      await how.mark(kept, from, run);
      await run(how.argv(kept));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };

  return {
    async state() {
      const version = await new Promise<string | null>(resolve =>
        execFile(NODE, ['--version'], { env: envForOthers(), timeout: 10_000, windowsHide: true }, (error, out) => resolve(error ? null : out.trim() || null)));
      return { there: !!version, ...version && { version }, enough: !!version && enough(version), least: LEAST_NODE, installs: !!installer, site: NODE_SITE };
    },

    install() {
      if (!installer) return Promise.reject(new Error(`Jacklings does not install Node.js on this computer: get it from ${NODE_SITE}.`));
      return installing ??= installed(installer).finally(() => { installing = undefined; });
    },
  };
}

/** `said`: each line it says, as it says it; `signal`: aborted, npm is stopped with all it started, and what it did is left as it is; `env`:
 * more for its environment, which npm reads as its settings (`npm_config_…`): unlike its arguments, no other user sees it. */
export interface Npming { said?(line: string): void; signal?: AbortSignal; env?: NodeJS.ProcessEnv }

const STOPPED = 'npm was stopped.';

/** npm neither looks for a newer npm nor says there is one. */
const QUIET_NPM = { npm_config_update_notifier: 'false' };

/** npm, run in a folder, without our secrets, as it runs a project's own scripts: on Windows it is `npm.cmd`, which only
 *  a shell runs, given one line with each argument quoted, and found on the PATH only, not in the folder. It ends with
 *  this process, however this ends. What it said, if it fails, is thrown. */
export function npm(folder: string, args: string[], { said, signal, env }: Npming = {}): Promise<void> {
  if (signal?.aborted) return Promise.reject(new Error(STOPPED));
  const settings = { ...env, ...QUIET_NPM };
  const { child, stop } = WINDOWS
    ? supervised([['npm.cmd', ...args].map(part => `"${part}"`).join(' ')], { cwd: folder, env: envForOthers({ ...settings, NoDefaultCurrentDirectoryInExePath: '1' }), shell: true })
    : supervised(['npm', ...args], { cwd: folder, env: envForOthers(settings) });
  signal?.addEventListener('abort', stop, { once: true });
  return new Promise((done, failed) => {
    let out = '', line = '';
    const heard = (chunk: Buffer) => {
      out += chunk;
      const lines = `${line}${chunk}`.split('\n');
      line = lines.pop()!;
      for (const one of lines) said?.(one);
    };
    child.stdout.on('data', heard);
    child.stderr.on('data', heard);
    child.on('error', error => failed(new Error(`${out}${error.message}`.trim())));
    child.on('close', code => {
      signal?.removeEventListener('abort', stop);
      if (line) said?.(line);
      if (code === 0) done();
      else if (signal?.aborted) failed(new Error(STOPPED));
      else failed(new Error(out.trim() || `npm ${args.join(' ')} failed.`));
    });
  });
}
