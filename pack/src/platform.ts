// The platform, asked to publish: its address, the token kept for it in a file (the recorder's home keeps it) or given
// to the release by GitHub, and every route and page of it that publishing and logging in know, in this one place.

import { readFileSync, rmSync } from 'node:fs';
import { setTimeout as nap } from 'node:timers/promises';
import { WORDS, type Kind, type Shelf } from '@jacklings/host';
import { TOKEN_REQUEST, writeSecret } from '@jacklings/engine';

const PLATFORM = 'https://jacklings.ai';

/** The hosts a platform may be asked at without https: this computer's. */
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Where the platform is: JACKLINGS_PLATFORM, else ours. Only over https, but on this computer. */
export function platformAddress(): string {
  const given = process.env.JACKLINGS_PLATFORM || PLATFORM;
  let url: URL;
  try { url = new URL(given); } catch { throw new Error(`The platform's address ${given} is no address.`); }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.includes(url.hostname)))
    throw new Error(`The platform's address ${url.origin} is not https: the token is only sent over https, or to this computer.`);
  return url.origin;
}

/** The platform's host, as it is said: `jacklings.ai`. */
export const hostOf = (at: Platform): string => new URL(at.address).host;

/** The page of the platform where one agrees to its terms and chooses the name one's stages are called by. */
export const CONNECT = '/connect';

/** A platform, and the token it is asked with, if any: the one kept for this very address, or the release's.
 * Every request with the token carries it as `Authorization: Bearer`. */
export interface Platform { address: string; token?: string }

/** The token kept in its file, with the address it belongs to: `{ address, token }`. */
interface Kept { address: string; token: string }

function keptIn(file: string): Kept | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Kept;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** The platform, with the token kept in this file for it, if one is. */
export function platformOf(file: string, address = platformAddress()): Platform {
  const kept = keptIn(file);
  return { address, ...kept?.address === address && { token: kept.token } };
}

/** Keeps this token in the file for the platform. → the platform, asked with it. */
function kept(file: string, address: string, token: string): Platform {
  writeSecret(file, JSON.stringify({ address, token } satisfies Kept));
  return { address, token };
}

/** Deletes the token kept in this file. */
export const forget = (file: string): void => rmSync(file, { force: true });

/** What the platform refused, with its status, in its own words. */
export class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** What an answer says went wrong: the routes of the platform say `{ error }`, those of its login `{ error, error_description }` or `{ message }`. */
interface Wrong { error?: unknown; error_description?: unknown; message?: unknown }

const whyOf = (at: Platform, status: number, { error, error_description, message }: Wrong): string =>
  [error_description, message, error].find(said => typeof said === 'string' && said) as string | undefined ?? `The platform at ${at.address} answered ${status}.`;

/** The answer of the platform to a request. */
/** The platform's answer, not followed where it sends the request on. */
async function reached(at: Platform, method: string, path: string, body?: Buffer | object): Promise<Response> {
  const file = Buffer.isBuffer(body);
  let answer: Response;
  try {
    answer = await fetch(`${at.address}${path}`, {
      method, body: body === undefined ? body : file ? new Uint8Array(body) : JSON.stringify(body), redirect: 'manual',
      headers: { ...at.token && { Authorization: `Bearer ${at.token}` }, ...body && { 'Content-Type': file ? 'application/octet-stream' : 'application/json' } },
    });
  } catch {
    throw new Error(`The platform at ${at.address} cannot be reached.`);
  }
  if (answer.status >= 300 && answer.status < 400)
    throw new Refused(answer.status, `The platform at ${at.address} sends ${path} on to ${answer.headers.get('location') ?? 'elsewhere'}: that is not followed, so that the token goes nowhere else. Is the address right?`);
  return answer;
}

async function asked<Answer>(at: Platform, method: string, path: string, { body, also = [] }: { body?: Buffer | object; also?: number[] } = {}): Promise<{ status: number; said: Answer }> {
  const answer = await reached(at, method, path, body);
  const said = await answer.json().catch(() => ({})) as Answer & Wrong;
  if (answer.ok || also.includes(answer.status)) return { status: answer.status, said };
  throw new Refused(answer.status, whyOf(at, answer.status, said));
}

/** Who the platform knows this command line as, in its login. */
const CLIENT = 'jacklings';

/** A code for this device to be let in by: `device_code` it alone knows, never shown or kept; the person types `user_code` on the page. */
interface DeviceCode { device_code: string; user_code: string; verification_uri: string; expires_in: number; interval: number }

/** Logs this device in to the platform: the person types the code `show` is given on the page it is given, which holds no code,
 * so that a link with a code in it is never one to trust, and lets it in there. It
 * asks every `interval` seconds (5 more each time the platform says to slow down) until they did, refused, or the code expired.
 * → the platform, asked with its new token, which is kept for it in the file. */
export async function loggedIn(file: string, address: string, show: (page: string, code: string) => void): Promise<Platform> {
  const anyone = { address }, { said: device } = await asked<DeviceCode>(anyone, 'POST', '/api/auth/device/code', { body: { client_id: CLIENT } });
  show(device.verification_uri, device.user_code);
  const ends = Date.now() + device.expires_in * 1000;
  for (let every = device.interval; ;) {
    await nap(every * 1000);
    const asking = { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: device.device_code, client_id: CLIENT };
    const { status, said } = await asked<{ access_token: string } & Wrong>(anyone, 'POST', '/api/auth/device/token', { body: asking, also: [400] });
    if (status !== 400) return kept(file, address, said.access_token);
    if (said.error === 'slow_down') every += 5;
    else if (said.error !== 'authorization_pending') throw new Refused(status, whyOf(anyone, status, said));
    if (Date.now() >= ends) throw new Error(`The code ${device.user_code} expired before this computer was let in.`);
  }
}

/** Whoever is logged in: the name they go by, the author they publish as (chosen once; null until then), and whether they agreed to the terms. */
export interface Me { name: string; author: string | null; agreed: boolean }

export const me = async (at: Platform): Promise<Me> => (await asked<Me>(at, 'GET', '/api/me')).said;

/** Ends the login on the platform, and deletes the token kept in the file: also when the platform cannot be reached or refuses, which is said. → why it could not be ended there, if so. */
export async function loggedOut(file: string, at: Platform): Promise<string | null> {
  const why = await asked(at, 'POST', '/api/auth/sign-out', { body: {} }).then(() => null, (error: Error) => error instanceof Refused && error.status === 401 ? null : error.message);
  forget(file);
  return why;
}

/** A version on the platform, as its row says. */
export interface Version { version: number }

/** The newest version of a stage, a lens or a JackPack on the platform that the one asking sees, null for none. */
export async function latest(at: Platform, to: Shelf, id: string): Promise<Version | null> {
  const { status, said } = await asked<Version>(at, 'GET', `/api/${WORDS[to].path}/${id}`, { also: [404] });
  return status === 404 ? null : said;
}

/** The versions of a stage, a lens or a JackPack on the platform that the one asking sees, the newest first; none for one not there. */
export async function versionsThere(at: Platform, to: Shelf, id: string): Promise<number[]> {
  const { status, said } = await asked<{ versions: Version[] }>(at, 'GET', `/api/${WORDS[to].path}/${id}`, { also: [404] });
  return status === 404 ? [] : said.versions.map(one => one.version);
}

/** The file of a version on the platform; null where it has none, as one unpublished or removed. */
export async function fileThere(at: Platform, to: Shelf, id: string, version: number): Promise<Buffer | null> {
  const path = `/api/${WORDS[to].path}/${id}/${version}/file`, answer = await reached(at, 'GET', path);
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Refused(answer.status, whyOf(at, answer.status, await answer.json().catch(() => ({})) as Wrong));
  return Buffer.from(await answer.arrayBuffer());
}

/** What is uploaded: its id (of a JackPack: `@author/name`), its version and where it is now, as the platform says;
 * `added`: the upload added it (201), else that very file was there already (200). */
export interface Uploaded { id: string; version: number; url: string; added: boolean }

async function posted(at: Platform, path: string, file: Buffer): Promise<Uploaded> {
  const { status, said } = await asked<Omit<Uploaded, 'added'>>(at, 'POST', path, { body: file });
  return { ...said, added: status === 201 };
}

/** To its shelf in the library: stages, lenses or JackPacks. */
export const uploaded = (at: Platform, to: Shelf, file: Buffer): Promise<Uploaded> => posted(at, `/api/${WORDS[to].path}`, file);

export interface TokenRequest { url: string; token: string }

export function tokenRequest(): TokenRequest | null {
  const url = process.env[TOKEN_REQUEST.url], token = process.env[TOKEN_REQUEST.token];
  return url && token ? { url, token } : null;
}

/** The platform, asked as the release: with the token GitHub gives this job for it, its audience. The token is never shown or kept. */
export async function asRelease(address: string, request: TokenRequest): Promise<Platform> {
  const url = new URL(request.url);
  url.searchParams.set('audience', address);
  const answer = await fetch(url, { headers: { Authorization: `bearer ${request.token}` }, redirect: 'manual' })
    .catch(() => { throw new Error('GitHub cannot be reached for the token of the release.'); });
  const { value } = await answer.json().catch(() => ({})) as { value?: unknown };
  if (!answer.ok || typeof value !== 'string' || !value) throw new Error(`GitHub gave no token for the release: it answered ${answer.status}.`);
  return { address, token: value };
}

/** What comes with Jacklings, uploaded by the release: public at once. */
export const releaseUpload = (at: Platform, file: Buffer): Promise<Uploaded> => posted(at, '/api/release', file);

/** A stage or a lens the app installs at its first start: of the release, by its id. */
export interface Brought { shelf: Kind; id: string }

/** What the app installs at its first start, as the release said it last, each at its newest version there. */
export const releaseBrings = async (at: Platform): Promise<(Brought & Version)[]> => (await asked<(Brought & Version)[]>(at, 'GET', '/api/release')).said;

/** The release says what the app installs at its first start. */
export const bringsPosted = async (at: Platform, brings: Brought[]): Promise<void> => void await asked(at, 'POST', '/api/release/brings', { body: { brings } });
