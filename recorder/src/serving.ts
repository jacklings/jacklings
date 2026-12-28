// One recorder serves a home. It says where it listens, in `<home>/serving.json`, from when it listens until it ends.
// `running` is the one way to find it: a file left by a recorder that is gone, or by another program on its port, is
// ignored, and the home's token goes only to the recorder that answers the run the file names.

import { timingSafeEqual } from 'node:crypto';
import { linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { Home } from './home.ts';

/** A recorder that serves this home: where it listens, its process, and the token it answers. */
export interface Running { port: number; pid: number; token: string }

/** What `serving.json` holds: the port, the process, and the run, which `/api/hello` answers without the token. */
interface Said { port: number; pid: number; run: string }

/** A recorder was not started: another one serves its home already. */
export class AlreadyServed extends Error {
  readonly pid: number;
  readonly port: number;
  constructor(home: Home, { pid, port }: { pid: number; port: number }) {
    super(`A recorder serves ${home.folder} already (process ${pid}, at http://127.0.0.1:${port}/): use that one, or give this one its own JACKLINGS_HOME.`);
    this.pid = pid;
    this.port = port;
  }
}

/** The names a server on 127.0.0.1 at this port is asked by from this computer: a web page that points a name of its own
 * at 127.0.0.1 is not asking it. */
export const hostsOf = (port: number): Set<string> => new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

/** Whether a request shows this token, as `Authorization: Bearer <token>`. */
export function hasToken(request: IncomingMessage, token: string): boolean {
  const given = Buffer.from(request.headers.authorization ?? ''), wanted = Buffer.from(`Bearer ${token}`);
  return token !== '' && given.length === wanted.length && timingSafeEqual(given, wanted);
}

const ASKED_FOR = 2000;

const errorCode = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code;

function textOf(path: string): string | null {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

/** Whether a process of this user runs with this pid: one of another user's is not ours. */
const ours = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** A file moved aside back in its place, unless another took the place meanwhile. */
function putBack(aside: string, place: string): void {
  try {
    linkSync(aside, place);
  } catch (error) {
    if (errorCode(error) !== 'EEXIST') throw error;
  }
}

/** The recorder this text of `serving.json` names, if it answers there as the run it names. */
async function answering(home: Home, text: string): Promise<Running | null> {
  try {
    const said = JSON.parse(text) as Partial<Said> | null;
    if (!Number.isInteger(said?.port) || !Number.isInteger(said?.pid) || typeof said?.run !== 'string' || !ours(said.pid!)) return null;
    const answer = await fetch(`http://127.0.0.1:${said.port}/api/hello`, { signal: AbortSignal.timeout(ASKED_FOR) });
    if (!answer.ok || ((await answer.json()) as { run?: unknown }).run !== said.run) return null;
    return { port: said.port!, pid: said.pid!, token: readFileSync(home.token, 'utf8').trim() };
  } catch {
    return null;
  }
}

/** The recorder that serves this home now, or null. */
export async function running(home: Home): Promise<Running | null> {
  const text = textOf(home.serving);
  return text === null ? null : answering(home, text);
}

/**
 * Says that this process serves the home at this port, as this run, unless a recorder serves it already: then
 * `AlreadyServed`. The file is only made where there is none, so of two that start at once, one serves. A file left
 * over is moved aside first and removed, unless it turns out to be another's that took its place meanwhile: that one
 * is put back. What it gives ends the saying; so does the end of the process.
 */
export async function claim(home: Home, { port, run }: { port: number; run: string }): Promise<() => void> {
  const mine = JSON.stringify({ port, pid: process.pid, run } satisfies Said, null, 2);
  mkdirSync(home.folder, { recursive: true });
  for (;;) {
    try {
      writeFileSync(home.serving, mine, { flag: 'wx', mode: 0o600 });
      break;
    } catch (error) {
      if (errorCode(error) !== 'EEXIST') throw error;
    }
    const there = textOf(home.serving);
    if (there === null) continue;
    const other = await answering(home, there);
    if (other) throw new AlreadyServed(home, other);
    const aside = `${home.serving}.${run}`;
    try {
      renameSync(home.serving, aside);
    } catch (error) {
      if (errorCode(error) === 'ENOENT') continue;
      throw error;
    }
    if (textOf(aside) !== there) putBack(aside, home.serving);
    rmSync(aside, { force: true });
  }
  const end = () => {
    if (textOf(home.serving) === mine) rmSync(home.serving, { force: true });
  };
  process.once('exit', end);
  return () => {
    process.off('exit', end);
    end();
  };
}
