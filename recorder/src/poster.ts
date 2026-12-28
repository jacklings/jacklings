// The poster of a scene's film: the player draws it in this computer's own Chrome or Edge, run unseen
// and driven over the DevTools protocol, from a page of its own.

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { clearLeft, envForOthers, making } from '@jacklings/engine';

const folderOf = (name: string): string | null => { try { return dirname(fileURLToPath(import.meta.resolve(name))); } catch { return null; } };
const PLAYER = folderOf('@jacklings/player'), THREE = folderOf('three');

/** The player and three.js, as the poster's page asks for them. */
function playerFile(path: string): [file: string, type: string] | null {
  if (!PLAYER || !THREE) return null;
  if (path === '/player.js' || path === '/brands.js') return [join(PLAYER, path), 'text/javascript'];
  if (path === '/player.css') return [join(PLAYER, '..', 'player.css'), 'text/css'];
  const three = /^\/three\/((?:addons\/)?[a-zA-Z0-9_/.-]+\.js)$/.exec(path);
  if (three && !three[1]!.includes('..')) return [join(THREE, three[1]!.replace(/^addons\//, '../examples/jsm/')), 'text/javascript'];
  return null;
}

function places(env: NodeJS.ProcessEnv): string[] {
  if (process.platform === 'darwin')
    return ['Google Chrome', 'Microsoft Edge', 'Chromium'].flatMap(app => ['/Applications', join(env.HOME ?? '', 'Applications')].map(folder => `${folder}/${app}.app/Contents/MacOS/${app}`));
  if (process.platform === 'win32')
    return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)
      .flatMap(folder => [join(folder!, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(folder!, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]);
  return ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable', 'chromium', 'chromium-browser']
    .flatMap(name => [`/usr/bin/${name}`, `/usr/local/bin/${name}`, `/snap/bin/${name}`]);
}

/** `JACKLINGS_BROWSER`, or Chrome or Edge where they are installed; null if none is there. */
export function browserIn(env = process.env): string | null {
  return [...env.JACKLINGS_BROWSER ? [env.JACKLINGS_BROWSER] : places(env)].find(file => existsSync(file)) ?? null;
}

const WIDE = 1280, HIGH = 720, WITHIN = 60_000;

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><link rel="stylesheet" href="/player.css">
<script type="importmap">{ "imports": { "three": "/three/three.module.js", "three/addons/": "/three/addons/", "@jacklings/player": "/player.js" } }</script>
</head><body style="margin: 0"><div id="scene" style="width: ${WIDE}px; height: ${HIGH}px"></div>
<script type="module">
  import { Player, unpack } from '@jacklings/player';
  window.poster = (async () => {
    const player = new Player(document.getElementById('scene'));
    player.load(await unpack(await (await fetch('/scene')).blob()));
    player.leave();
    return { jpeg: player.poster() };
  })();
</script></body></html>`;

type Answer = { id: number; result?: Record<string, unknown>; error?: { message: string } };

/** The browser's end of `--remote-debugging-pipe`: JSON messages, each ended by a NUL. */
class DevTools {
  private asked = 0;
  private readonly waiting = new Map<number, (answer: Answer) => void>();
  private readonly to: Writable;

  constructor(browser: ChildProcess) {
    this.to = (browser.stdio[3] as Writable).on('error', () => {});
    let heard = '';
    (browser.stdio[4] as Readable).setEncoding('utf8').on('data', (chunk: string) => {
      heard += chunk;
      for (let end = heard.indexOf('\0'); end >= 0; end = heard.indexOf('\0')) {
        const answer = JSON.parse(heard.slice(0, end)) as Answer;
        heard = heard.slice(end + 1);
        this.waiting.get(answer.id)?.(answer);
        this.waiting.delete(answer.id);
      }
    });
  }

  async send(method: string, params: object = {}, sessionId?: string): Promise<Record<string, unknown>> {
    const id = ++this.asked, answer = new Promise<Answer>(answered => this.waiting.set(id, answered));
    this.to.write(`${JSON.stringify({ id, method, params, ...sessionId && { sessionId } })}\0`);
    const { result, error } = await answer;
    if (error) throw new Error(error.message);
    return result!;
  }
}

async function drawn(browser: ChildProcess, url: string): Promise<string | null> {
  const tools = new DevTools(browser);
  const { targetId } = await tools.send('Target.createTarget', { url });
  const { sessionId } = await tools.send('Target.attachToTarget', { targetId, flatten: true }) as { sessionId: string };
  while (browser.exitCode === null && !browser.killed) {
    const evaluated = await tools.send('Runtime.evaluate', { expression: 'window.poster ?? null', awaitPromise: true, returnByValue: true }, sessionId).catch(() => null);
    const { result, exceptionDetails } = (evaluated ?? {}) as { result?: { value: { jpeg: string | null } | null }; exceptionDetails?: { exception?: { description?: string }; text: string } };
    if (exceptionDetails) throw new Error((exceptionDetails.exception?.description ?? exceptionDetails.text).split('\n')[0]);
    if (result?.value) return result.value.jpeg;
    await sleep(100);
  }
  return null;
}

const PROFILE = 'jacklings-poster';

/** Clears the browser profiles left by recorders that ended before their poster was drawn. */
export const clearPosters = (): void => clearLeft(tmpdir(), name => name.startsWith(PROFILE));

/** The film's poster take of a scene's file as a JPEG data URL, as a player of 1280 × 720 draws it; null if its film has none. */
export async function posterOf(browser: string, scene: Buffer, signal: AbortSignal): Promise<string | null> {
  if (!PLAYER || !THREE) throw new Error('The player is not installed.');
  const server = createServer((request, response: ServerResponse) => {
    const path = new URL(request.url ?? '/', 'http://here').pathname, file = playerFile(path);
    const [body, type] = path === '/' ? [PAGE, 'text/html; charset=utf-8'] : path === '/scene' ? [scene, 'application/gzip']
      : file && existsSync(file[0]) ? [readFileSync(file[0]), file[1]] : [null, ''];
    if (!body) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': type }).end(body);
  });
  await new Promise<void>((listening, refused) => server.once('error', refused).listen(0, '127.0.0.1', listening));
  const profile = join(tmpdir(), making(PROFILE));
  mkdirSync(profile, { mode: 0o700 });
  const running = spawn(browser, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, `--window-size=${WIDE},${HIGH}`,
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], env: envForOthers() });
  const over = new AbortController(), exited = new Promise<void>(gone => running.once('exit', () => gone()).once('error', () => gone()));
  try {
    return await Promise.race([
      drawn(running, `http://127.0.0.1:${(server.address() as AddressInfo).port}/`),
      new Promise<never>((_, failed) => running.once('error', failed).once('exit', () => failed(new Error('The browser closed.')))),
      sleep(WITHIN, null, { signal: AbortSignal.any([signal, over.signal]) }).then(() => { throw new Error(`It took over ${WITHIN / 1000} seconds.`); }),
    ]);
  } finally {
    over.abort();
    running.kill();
    server.close();
    server.closeAllConnections();
    await exited;
    // Programs the browser started may still write there for a moment.
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
