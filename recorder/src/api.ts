// The local API (API.md): what shows the recorder, like the desktop app, talks to it here.
// It answers on 127.0.0.1 only, under its own host names, to whoever shows the token.

import { randomBytes } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { isAbsolute } from 'node:path';
import { installs, usualOf, writeSecret } from '@jacklings/engine';
import { create, nameProblem, problemOf } from '@jacklings/create';
import { isPackName, KIND_NAMES, SHELF_NAMES, WORDS, type Shelf } from '@jacklings/host';
import { coverBytes, ID, lensRunOf } from '@jacklings/scene';
import { keepKey, setups } from './ais.ts';
import type { Home } from './home.ts';
import type { Library } from './library.ts';
import type { Recorder } from './recorder.ts';
import { usersOf, type JackPackChange } from './jackpacks.ts';
import { isProject } from '@jacklings/pack';
import { isObject, startWishOf } from './start.ts';
import { IMPORT_BYTES, type Listed, type Unread } from './scenes.ts';
import { AlreadyServed, claim, hasToken, hostsOf, running } from './serving.ts';
import about from '../package.json' with { type: 'json' };

export const VERSION: string = about.version;

const TOKEN_BYTES = 32;
const TOKEN = new RegExp(`^[\\w-]{${Math.ceil(TOKEN_BYTES * 4 / 3)}}$`);

function keptToken(home: Home): string | null {
  try {
    return readFileSync(home.token, 'utf8').trim();
  } catch {
    return null;
  }
}

/** The home's token, kept as it is if it is one the recorder made, else a new one: written again either way, readable only by its owner. */
function tokenOf(home: Home): string {
  const kept = keptToken(home), token = kept && TOKEN.test(kept) ? kept : randomBytes(TOKEN_BYTES).toString('base64url');
  writeSecret(home.token, `${token}\n`);
  return token;
}

function send(response: ServerResponse, body: unknown, status = 200, type = 'application/json'): void {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "frame-ancestors 'none'" });
  response.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const failed = (response: ServerResponse, error: string, status = 400): void => send(response, { error }, status);
const done = (response: ServerResponse, why: string | null): void => (why ? failed(response, why) : send(response, { ok: true }));

function attached(response: ServerResponse, { name, file }: { name: string; file: Buffer }): void {
  response.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  send(response, file, 200, 'application/gzip');
}

class TooBig extends Error {}
class NoJson extends Error {}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new NoJson();
  }
}

/** `most`: the most bytes it may have. */
async function bytes(request: IncomingMessage, most = IMPORT_BYTES): Promise<Blob> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > most) throw new TooBig();
    parts.push(chunk);
  }
  return new Blob(parts.map(part => new Uint8Array(part)));
}

type Wish = Record<string, unknown>;

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

async function json(request: IncomingMessage): Promise<Wish> {
  const wish = parsed(await (await bytes(request)).text() || '{}');
  return isObject(wish) ? wish : {};
}

/** A folder given by its whole path. */
const wholePath = (value: unknown): value is string => typeof value === 'string' && isAbsolute(value);

/** Lends folders for as long as the request stays open: what becomes of each stage or lens in them is a line of JSON. */
function lend(library: Library, wish: Wish, response: ServerResponse): void {
  const folders = Array.isArray(wish.folders) && wish.folders.every(wholePath) ? wish.folders : [];
  if (!folders.length) return failed(response, 'Which folders? Each by its whole path: { folders: [...] }');
  response.setHeader('Content-Type', 'application/x-ndjson');
  response.setHeader('Cache-Control', 'no-store');
  const lending = library.lend(folders, change => response.write(`${JSON.stringify(change)}\n`));
  response.on('close', () => lending.end());
  response.flushHeaders();
}

/** Makes a project to build in, as `npm create jacklings` does: copies the template, so it needs no Node.js. */
async function project(wish: Wish, response: ServerResponse): Promise<void> {
  const name = text(wish.name) ?? '', parent = wish.parent;
  if (!wholePath(parent) || !statSync(parent, { throwIfNoEntry: false })?.isDirectory()) return failed(response, 'In which folder? Its whole path, of a folder that is there: { name, parent }');
  const problem = problemOf(name, parent);
  if (problem) return failed(response, problem);
  send(response, { folder: create(name, parent) });
}

const NO_PROJECT = 'Which project? Its whole path, of a folder with a package.json';

/** What an install is asked to change of the project's JackPacks: nothing, one added, by its name or as its file, or one taken out. */
function changeOf({ add, remove }: Wish): JackPackChange | undefined {
  if (add === undefined && remove === undefined) return undefined;
  if (typeof remove === 'string' && add === undefined) return { remove };
  if (typeof add === 'string' && remove === undefined) return { add };
  if (isObject(add) && typeof add.file === 'string' && remove === undefined) return { add: new Blob([new Uint8Array(Buffer.from(add.file, 'base64'))]) };
  throw new Error('Which JackPack? { add: "@author/name" }, { add: { file: "<its bytes in base64>" } } or { remove: "@author/name" }');
}

/** Installs a project with the computer's npm, saying how far it is in lines of JSON, with a JackPack added to it or taken out if asked.
 *  Closing the request stops npm, and leaves the project as far as it got. */
async function install(recorder: Recorder, wish: Wish, response: ServerResponse): Promise<void> {
  const folder = wish.folder;
  if (!wholePath(folder) || !isProject(folder)) return failed(response, `${NO_PROJECT}: { folder }`);
  if (!(await recorder.node.state()).enough) return failed(response, 'Installing a project needs Node.js.');
  const change = changeOf(wish), told = (line: object) => response.write(`${JSON.stringify(line)}\n`), closed = new AbortController();
  response.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
  response.on('close', () => closed.abort());
  try {
    await recorder.install(folder, { said: line => line.trim() && told({ say: line }), signal: closed.signal }, change);
    told({ done: { folder } });
  } catch (error) {
    if (!closed.signal.aborted) told({ error: (error as Error).message });
  }
  response.end();
}

async function setUp(recorder: Recorder, kind: string, action: string, wish: Wish): Promise<{ ok: true; url?: string | null } | { error: string }> {
  const mind = Object.hasOwn(recorder.ais.kinds, kind) ? recorder.ais.kinds[kind] : undefined;
  if (!mind) return { error: 'There is no such AI.' };
  if (action === 'install' && installs(mind)) {
    await recorder.ais.install(kind);
    return { ok: true };
  }
  if (action === 'login' && mind.login) return { ok: true, url: (await mind.login()).url };
  if (action === 'logout' && mind.logout) {
    await mind.logout();
    return { ok: true };
  }
  const provider = text(wish.provider), key = text(wish.key);
  if (action === 'key' && mind.keys && provider && key) {
    const tried = await keepKey(recorder.ais, kind, provider, key);
    return tried ? { error: tried } : { ok: true };
  }
  if (action === 'forget' && mind.keys && provider) {
    await mind.keys.forget(provider);
    return { ok: true };
  }
  return { error: 'That cannot be done.' };
}

/** How each shelf calls what is on it: a stage or a lens `author/name`, a JackPack by its npm name (`@mia/fences`). */
const IDS: Record<Shelf, (id: string) => boolean> = { stage: id => ID.test(id), lens: id => ID.test(id), jackpack: isPackName };

/** The id of what is on a shelf that a path's parts begin with, of one part or two, and the parts after it. */
function idIn(parts: string[], shelf: Shelf): [id: string, rest: string[]] | null {
  const count = [1, 2].find(count => count <= parts.length && IDS[shelf](parts.slice(0, count).join('/')));
  return count ? [parts.slice(0, count).join('/'), parts.slice(count)] : null;
}

/** One that is not read says none: it comes last. */
const beganOf = (scene: Listed | Unread): number => ('began' in scene ? scene.began : 0);

async function handle(recorder: Recorder, request: IncomingMessage, response: ServerResponse, { token, run, hosts }: { token: string; run: string; hosts: Set<string> }): Promise<void> {
  const { scenes, library } = recorder;
  // A web page that points a name of its own at 127.0.0.1 gets nothing.
  if (!hosts.has(request.headers.host ?? '')) return failed(response, 'This is not asked of this computer.', 403);
  const url = new URL(request.url ?? '/', 'http://here'), path = url.pathname;
  if (!path.startsWith('/api/')) return failed(response, 'There is nothing here.', 404);
  if (request.method === 'GET' && path === '/api/hello') return send(response, { recorder: true, version: VERSION, run });
  if (!hasToken(request, token)) return failed(response, 'Who asks? Show the token (Authorization: Bearer <token>).', 401);

  const [what, ...rest] = path.split('/').slice(2), [id, action, ...more] = rest;
  const shelf = SHELF_NAMES.find(one => WORDS[one].path === what), kind = KIND_NAMES.find(one => one === shelf), kept = shelf ? idIn(rest, shelf) : null;
  const lens = what === 'scenes' && action === 'layers' ? idIn(more, 'lens') : null;
  const nothing = () => failed(response, 'There is nothing here.', 404), refused = what === 'scenes' ? scenes.refused(id) : null;

  if (request.method === 'GET') {
    if (path === '/api/minds') {
      const minds = await recorder.ais.available();
      return send(response, { minds, usual: usualOf(minds) });
    }
    if (path === '/api/setup') return send(response, await setups(recorder.ais));
    if (path === '/api/node') return send(response, await recorder.node.state());
    if (path === '/api/projects/problem') {
      const name = url.searchParams.get('name') ?? '', parent = url.searchParams.get('parent');
      if (parent !== null && !wholePath(parent)) return failed(response, 'In which folder? Its whole path: ?name=…&parent=…');
      return send(response, { problem: parent === null ? nameProblem(name) : problemOf(name, parent) });
    }
    if (path === '/api/projects/users') {
      const folder = url.searchParams.get('folder');
      if (!wholePath(folder) || !isProject(folder)) return failed(response, `${NO_PROJECT}: ?folder=…&jackpack=…`);
      return send(response, await usersOf(folder, url.searchParams.get('jackpack') ?? ''));
    }
    if (what === 'setup' && action === 'providers') return send(response, await (Object.hasOwn(recorder.ais.kinds, id ?? '') ? recorder.ais.kinds[id!] : undefined)?.keys?.providers() ?? []);
    if (path === '/api/stages') return send(response, await recorder.stages());
    if (path === '/api/jackpacks') return send(response, (await library.all()).filter(one => one.kind === 'jackpack').map(one => library.about(one)));
    if (path === '/api/lenses') return send(response, await recorder.lenses());
    if (path === '/api/refused') return send(response, library.refused());
    if (path === '/api/from-platform') return send(response, recorder.fromPlatform);
    if (kept) {
      const one = await library.get(kept[0]), [wanted] = kept[1];
      if (!one || one.kind !== shelf || kept[1].length > 1) return nothing();
      if (wanted === 'file') {
        const as = url.searchParams.get('as'), version = url.searchParams.get('version');
        return attached(response, await library.shared(one.id, as === null && version === null ? undefined : { id: as ?? '', version: Number(version) }));
      }
      if (wanted === 'cover') {
        const cover = coverBytes((await library.card(one.id))?.cover);
        return cover ? send(response, Buffer.from(cover), 200, 'image/jpeg') : failed(response, `This ${WORDS[shelf!].one} has no cover.`, 404);
      }
      if (wanted === 'license') {
        const text = (await library.card(one.id))?.licenseText;
        return text ? send(response, Buffer.from(text), 200, 'text/plain; charset=utf-8') : failed(response, `This ${WORDS[shelf!].one} states no licence.`, 404);
      }
      const built = one.kind === 'stage' && one.built;
      if (built && wanted === 'preview') return send(response, { things: built.preview, looks: built.looks });
      if (built && !wanted) {
        const given = parsed(url.searchParams.get('params') || '{}');
        return send(response, { ...library.about(one), ...await recorder.stage(one.id), ...await recorder.fit(one.id, startWishOf({ ...isObject(given) && given, stage: one.id })) });
      }
    }
    if (path === '/api/scenes')
      return send(response, scenes.all().sort((one, other) => beganOf(other) - beganOf(one)));
    if (path === '/api/settings')
      return send(response, { scenes: scenes.kepts().length, busy: recorder.busy(), folder: recorder.home.scenes, home: recorder.home.folder });
    if (what === 'scenes' && scenes.known(id)) {
      if (action === 'layers' && !more.length) {
        return send(response, {
          layers: scenes.layers(id), makings: scenes.makings(id), failed: scenes.failed(id),
          working: scenes.working.get(id) ?? null });
      }
      if (action === 'cover') {
        const cover = scenes.coverFile(id);
        return cover ? send(response, readFileSync(cover), 200, 'image/jpeg') : failed(response, 'This scene has no cover.', 404);
      }
      if (action === 'file') return attached(response, await scenes.packed(id));
      if (!action) {
        const from = Math.max(0, Number(url.searchParams.get('from')) || 0);
        return send(response, { about: scenes.listed(id), jacklings: scenes.jacklings(id), usage: scenes.usage(id), from, record: scenes.record(id, from), ...from === 0 && { stage: scenes.stage(id), looks: scenes.looks(id) } });
      }
    }
    return refused ? failed(response, refused) : nothing();
  }
  if (request.method !== 'POST') return failed(response, 'Ask with GET or POST.', 405);

  if (path === '/api/scenes/import') {
    const brought = await scenes.import(await bytes(request));
    if ('error' in brought) return failed(response, brought.error);
    void recorder.poster(brought.id);
    return send(response, brought);
  }
  if (kind && rest.join('/') === 'install') return send(response, library.about(await library.install(await bytes(request), kind)));
  const wish = await json(request);
  if (path === '/api/scenes') return send(response, { id: await recorder.start(startWishOf(wish)) });
  if (path === '/api/forget') return done(response, recorder.forget(wish.what === 'everything'));
  if (path === '/api/lend') return lend(library, wish, response);
  if (path === '/api/projects') return project(wish, response);
  if (path === '/api/projects/install') return install(recorder, wish, response);
  if (path === '/api/node/install') {
    await recorder.node.install();
    return send(response, { ok: true });
  }
  if (what === 'setup') {
    const set = await setUp(recorder, id ?? '', action ?? '', wish);
    return 'error' in set ? failed(response, set.error) : send(response, set);
  }
  if (kept && (await library.get(kept[0]))?.kind === shelf && kept[1].join('/') === 'remove') {
    library.remove(kept[0]);
    return send(response, { ok: true });
  }
  if (refused && action === 'delete') {
    scenes.delete(id!);
    return send(response, { ok: true });
  }
  if (refused) return failed(response, refused);
  if (what === 'scenes' && scenes.known(id)) {
    if (lens && !lens[1].length) {
      if (!('shows' in wish)) return failed(response, 'What does it show?');
      const why = recorder.live(id) ? 'The scene is live.' : recorder.workedOn(id) ? 'The scene is being worked on already.' : await recorder.setLayer(id, lens[0], wish.shows);
      if (!why) void recorder.poster(id);
      return done(response, why);
    }
    if (more.length) return nothing();
    if (action === 'lenses') {
      const run = lensRunOf(wish);
      if (typeof run === 'string') return failed(response, run);
      const ran = await recorder.run(id, run);
      return done(response, 'refused' in ran ? ran.refused : null);
    }
    if (action === 'stop' || action === 'end') {
      if (!scenes.running(id)) return failed(response, 'The scene is not going.');
      scenes.going.get(id)![action]();
      return send(response, { ok: true });
    }
    if (action === 'delete') {
      if (recorder.live(id)) return failed(response, 'End the scene first.');
      if (recorder.workedOn(id)) return failed(response, 'It is being worked on: let that finish first.');
      scenes.delete(id);
      return send(response, { ok: true });
    }
    if (action === 'cover') return done(response, scenes.setCover(id, wish.jpeg) ? null : 'That is no picture.');
    if (action === 'words') return done(response, scenes.setWords(id, wish.title, wish.teaser));
  }
  return nothing();
}

export interface Serving {
  server: Server;
  port: number;
  /** Who this run of the recorder is: `/api/hello` answers it, to anyone. */
  run: string;
  /** Ends the scenes that run, which ends their AIs' processes, and the serving of the home. */
  stop(why: string): void;
}

/**
 * The home's recorder serving at this port (0 takes a free one), and saying so in the home, until it stops. One recorder
 * serves a home: when another does already, this one does not start (`AlreadyServed`).
 */
export async function serve(recorder: Recorder, port: number): Promise<Serving> {
  const { home } = recorder, there = await running(home);
  if (there) throw new AlreadyServed(home, there);
  const asked = { token: tokenOf(home), run: randomBytes(16).toString('base64url'), hosts: new Set<string>() };
  const server = createServer((request, response) => {
    handle(recorder, request, response, asked).catch((error: Error) => {
      if (error instanceof NoJson) return failed(response, 'That is no JSON.');
      if (error instanceof TooBig) return failed(response, 'This file is too big.', 413);
      const said = error.message || String(error);
      if (!(error instanceof TypeError || error instanceof RangeError || error instanceof ReferenceError)) return failed(response, said);
      send(response, { error: said, thrown: { name: error.name, message: said, stack: error.stack } }, 500);
    });
  });
  await new Promise<void>((listening, refused) => {
    server.once('error', refused);
    server.listen(port, '127.0.0.1', listening);
  });
  const at = (server.address() as AddressInfo).port;
  asked.hosts = hostsOf(at);
  const unclaim = await claim(home, { port: at, run: asked.run }).catch((error: Error) => {
    server.close();
    throw error;
  });
  recorder.library.watch();
  void recorder.takeUp();
  return {
    server, port: at, run: asked.run,
    stop(why) {
      unclaim();
      recorder.close(why);
      server.close();
      server.closeAllConnections();
    },
  };
}
