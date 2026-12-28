// The npm registry a project's JackPacks install from, served while one install runs: read only, on 127.0.0.1, to npm
// alone, which shows a token of this serving's own. A package is a JackPack if the project names it as one; every
// other comes from npm, also one that shares a JackPack's scope, as the SDK's do. A name finds a package's versions, a
// hash finds a file: nothing asked for is made into a path.

import { createHash, randomBytes } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { jackpackOf, namedIn, packageJsonOf } from '@jacklings/host';
import { fileThere, versionsThere, type Platform } from '@jacklings/pack';
import { hasToken, hostsOf } from './serving.ts';

/** What of a package.json npm is told of a version: what it needs to install it. */
const TOLD = ['name', 'version', 'dependencies', 'peerDependencies'];

/** A package: what its package.json says, its file, and the file's sha512. */
interface Packed { about: { name: string; version: string; [key: string]: unknown }; bytes: Buffer; hash: Buffer }

/** A JackPack's file, read as whoever publishes or adds one has it read. Throws for one that is none. */
async function packedOf(bytes: Buffer, from: string): Promise<Packed> {
  const file = new Blob([new Uint8Array(bytes)]);
  await jackpackOf(file).catch((error: Error) => { throw new Error(`${from}: ${error.message}`); });
  return { about: await packageJsonOf(file) as Packed['about'], bytes, hash: createHash('sha512').update(bytes).digest() };
}

const scopeOf = (name: string): string => name.slice(0, name.indexOf('/'));

function answer(response: ServerResponse, status: number, body: Buffer | object, type = 'application/json'): void {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

/** A name as npm asks for it, its scope's slash escaped: `/@jacklings%2fbody`. */
function nameIn(path: string): string {
  try {
    return decodeURIComponent(path.slice(1));
  } catch {
    return '';
  }
}

/** A registry served for npm: what npm is given to ask it, until it is closed. */
export interface Registry {
  args: string[]; env: NodeJS.ProcessEnv;
  /** What a JackPack served calls a JackPack and the project does not name: by its name, which JackPack does. */
  unnamed: Map<string, string>;
  close(): void;
}

/** The files of JackPacks read from a platform, by where they are: a version there never changes. */
const read = new Map<string, Packed>();

/** A JackPack's versions on the platform; none where it is no JackPack there. */
async function jackpackThere(platform: Platform, name: string): Promise<Packed[]> {
  const versions = await Promise.all((await versionsThere(platform, 'jackpack', name)).map(async version => {
    const at = `${platform.address} ${name} ${version}`, file = read.has(at) ? null : await fileThere(platform, 'jackpack', name, version);
    if (file) read.set(at, await packedOf(file, `${name} on the platform`));
    return read.get(at) ?? [];
  }));
  return versions.flat();
}

/** What a package needs installed beside it, by its package.json. */
export const neededBy = (about: Record<string, unknown>): string[] =>
  [about.dependencies, about.peerDependencies].flatMap(section => Object.keys((section ?? {}) as object));

/** Serves the JackPacks a project names from the platform, and no other name: a package's packument at `/<name>`, every
 * version there with its file at `/-/<sha512 of the file, hex>.tgz` and its integrity. npm asks it for their scopes;
 * whatever else is in such a scope, as the SDK's packages are, it sends on to `npms`, npm's own registry, but for what a
 * JackPack served calls one and the project does not name: that is nowhere, or npm would give what someone else may hold there. */
export async function servedRegistry(npms: string, platform: Platform, names: string[]): Promise<Registry> {
  const token = randomBytes(32).toString('base64url'), byName = new Map(await Promise.all([...new Set(names)].map(async name => [name, await jackpackThere(platform, name)] as const)));
  const byPath = new Map([...byName.values()].flat().map(one => [`/-/${one.hash.toString('hex')}.tgz`, one])), unnamed = new Map<string, string>();
  for (const { about } of byPath.values()) for (const name of namedIn(about) ?? []) if (!byName.has(name)) unnamed.set(name, about.name);
  const scopes = new Set([...byName.keys(), ...unnamed.keys()].map(scopeOf));
  let hosts = new Set<string>(), url = '';
  const packument = (versions: Packed[]) => ({
    name: versions[0]!.about.name,
    versions: Object.fromEntries(versions.map(({ about, hash }) =>
      [about.version, { ...Object.fromEntries(TOLD.filter(key => Object.hasOwn(about, key)).map(key => [key, about[key]])), dist: { tarball: `${url}-/${hash.toString('hex')}.tgz`, integrity: `sha512-${hash.toString('base64')}` } }])),
  });
  const server = createServer((request, response) => {
    if (!hosts.has(request.headers.host ?? '')) return answer(response, 403, { error: 'This is not asked of this computer.' });
    if (request.method !== 'GET') return answer(response, 405, { error: 'Ask with GET.' });
    if (!hasToken(request, token)) return answer(response, 401, { error: 'Who asks? Show the token.' });
    const { pathname } = new URL(request.url ?? '/', url), file = byPath.get(pathname), name = nameIn(pathname), versions = byName.get(name);
    if (file) return answer(response, 200, file.bytes, 'application/octet-stream');
    if (versions?.length) return answer(response, 200, packument(versions));
    if (versions || unnamed.has(name) || !scopes.has(scopeOf(name))) return answer(response, 404, { error: 'There is nothing here.' });
    response.writeHead(302, { Location: `${npms.replace(/\/$/, '')}${pathname}`, 'Cache-Control': 'no-store' }).end();
  });
  await new Promise<void>((listening, refused) => {
    server.once('error', refused);
    server.listen(0, '127.0.0.1', listening);
  });
  const { port } = server.address() as AddressInfo;
  hosts = hostsOf(port);
  url = `http://127.0.0.1:${port}/`;
  return {
    args: [...scopes].sort().map(scope => `--${scope}:registry=${url}`),
    env: { [`npm_config_//127.0.0.1:${port}/:_authToken`]: token },
    unnamed,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
