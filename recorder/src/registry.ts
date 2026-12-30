// The npm registry a project's JackPacks install from, served while one install runs: read only, on 127.0.0.1, to npm
// alone, which shows a token of this serving's own. A package is a JackPack if the project names it as one; every
// other comes from npm, also one that shares a JackPack's scope, as the SDK's do, but in development those of a checkout (checkout.ts). A name finds a package's versions, a
// hash finds a file: nothing asked for is made into a path.

import { createHash, randomBytes } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { jackpackOf, namedIn, packageJsonOf, versionSaid } from '@jacklings/host';
import { fileThere, versionsThere, type Platform } from '@jacklings/pack';
import type { FromCheckout } from './checkout.ts';
import { goTogether } from './ranges.ts';
import { hasToken, hostsOf } from './serving.ts';

/** What of a package.json npm is told of a version: what it needs to install it. */
const TOLD = ['name', 'version', 'bin', 'dependencies', 'peerDependencies'];

/** A package: what its package.json says, its file, and the file's sha512. */
interface Packed { about: { name: string; version: string; [key: string]: unknown }; bytes: Buffer; hash: Buffer }

/** A JackPack's file, read as whoever publishes or adds one has it read. Throws for one that is none. */
async function packedOf(bytes: Buffer): Promise<Packed> {
  const file = new Blob([new Uint8Array(bytes)]);
  await jackpackOf(file);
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
  /** The versions of JackPacks on the platform that are not served, as they cannot be read: by name, why, the newest first. */
  refused: Map<string, string[]>;
  close(): void;
}

/** The files of JackPacks read from a platform, or why one cannot be, by where they are: a version there never changes. */
const read = new Map<string, Packed | Error>();

/** A JackPack's versions on the platform, and why those are refused that cannot be read, as one an older packer made: the others
 * install all the same. None where it is no JackPack there. */
async function jackpackThere(platform: Platform, name: string): Promise<{ served: Packed[]; refused: string[] }> {
  const versions = (await Promise.all((await versionsThere(platform, 'jackpack', name)).map(async version => {
    const at = `${platform.address} ${name} ${version}`, file = read.has(at) ? null : await fileThere(platform, 'jackpack', name, version);
    if (file) read.set(at, await packedOf(file).catch((error: Error) => new Error(`${name} ${versionSaid(version)}: ${error.message}`)));
    return read.get(at) ?? [];
  }))).flat();
  return { served: versions.filter((one): one is Packed => !(one instanceof Error)), refused: versions.flatMap(one => (one instanceof Error ? [one.message] : [])) };
}

/** What a package needs installed beside it, by its package.json. */
export const neededBy = (about: Record<string, unknown>): string[] =>
  [about.dependencies, about.peerDependencies].flatMap(section => Object.keys((section ?? {}) as object));

/** The versions of a JackPack a project can have beside what it asks for: all where none is, so that npm says what is in the way. */
function fitting(versions: Packed[], wanted: Readonly<Record<string, string>>): Packed[] {
  const fits = versions.filter(({ about }) => Object.entries({ ...about.dependencies as object, ...about.peerDependencies as object } as Record<string, string>)
    .every(([name, range]) => wanted[name] === undefined || goTogether(wanted[name], range)));
  return fits.length ? fits : versions;
}

/** Serves the JackPacks a project names from the platform, and no other name: a package's packument at `/<name>`, every
 * version there that can be read with its file at `/-/<sha512 of the file, hex>.tgz` and its integrity. npm asks it for their scopes;
 * whatever else is in such a scope, as the SDK's packages are, it sends on to `npms`, npm's own registry, but for what a
 * JackPack served calls one and the project does not name: that is nowhere, or npm would give what someone else may hold there.
 * `wanted`: what the project asks for, by name: of a JackPack only the versions are served that go with it, so a project on an SDK keeps the JackPacks
 * made for that. `sdk`: packages of a checkout, each in this one version at `/<name>`, its file at `/-/<name>`, in the place of npm's. */
export async function servedRegistry(npms: string, platform: Platform, names: string[], wanted: Readonly<Record<string, string>> = {}, sdk: FromCheckout[] = []): Promise<Registry> {
  const token = randomBytes(32).toString('base64url'), there = await Promise.all([...new Set(names)].map(async name => [name, await jackpackThere(platform, name)] as const));
  const byName = new Map(there.map(([name, { served }]) => [name, fitting(served, wanted)])), refused = new Map(there.map(([name, { refused }]) => [name, refused]));
  const byPath = new Map([...byName.values()].flat().map(one => [`/-/${one.hash.toString('hex')}.tgz`, one])), unnamed = new Map<string, string>();
  for (const { about } of byPath.values()) for (const name of namedIn(about) ?? []) if (!byName.has(name)) unnamed.set(name, about.name);
  const local = new Map(sdk.filter(({ about }) => !byName.has(about.name)).map(one => [one.about.name, one]));
  const scopes = new Set([...byName.keys(), ...unnamed.keys(), ...local.keys()].map(scopeOf));
  let hosts = new Set<string>(), url = '';
  const told = (about: Packed['about']) => Object.fromEntries(TOLD.filter(key => Object.hasOwn(about, key)).map(key => [key, about[key]]));
  const packument = (versions: Packed[]) => ({
    name: versions[0]!.about.name,
    versions: Object.fromEntries(versions.map(({ about, hash }) =>
      [about.version, { ...told(about), dist: { tarball: `${url}-/${hash.toString('hex')}.tgz`, integrity: `sha512-${hash.toString('base64')}` } }])),
  });
  const server = createServer((request, response) => {
    if (!hosts.has(request.headers.host ?? '')) return answer(response, 403, { error: 'This is not asked of this computer.' });
    if (request.method !== 'GET') return answer(response, 405, { error: 'Ask with GET.' });
    if (!hasToken(request, token)) return answer(response, 401, { error: 'Who asks? Show the token.' });
    const { pathname } = new URL(request.url ?? '/', url), file = byPath.get(pathname), name = nameIn(pathname), versions = byName.get(name);
    if (file) return answer(response, 200, file.bytes, 'application/octet-stream');
    const here = local.get(name), itsFile = local.get(nameIn(pathname.slice('/-'.length)));
    if (here) return answer(response, 200, { name, versions: { [here.about.version]: { ...told(here.about), dist: { tarball: `${url}-/${name}` } } } });
    if (itsFile) return void itsFile.file().then(bytes => answer(response, 200, bytes, 'application/octet-stream'), (error: Error) => answer(response, 422, { error: error.message }));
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
    refused,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
