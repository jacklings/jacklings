// The platform from the command line, against a fake one on this computer: logging in by a device code (its login's
// device authorization), who is logged in, logging out, and publishing a stage or a JackPack after the project's
// tests, by a person or by the release with the token a fake GitHub gives its job.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { after, before, test } from 'node:test';
import { TOKEN_REQUEST } from '@jacklings/engine';
import { fromFile, jackpackOf, toFile } from '@jacklings/host';
import { homeAt } from '../src/home.ts';
import { OWN_NAME, publish } from '@jacklings/pack';
import { folderOf, MEADOW } from './help.ts';

const CLI = join(import.meta.dirname, '..', 'src', 'cli.ts');
const TOKEN = 'token-of-mia';
const DEVICE = 'device-code-of-this-computer';
/** What the release's job asks GitHub with, and the token GitHub gives it for the platform. */
const REQUEST = 'request-of-the-job';
const OIDC = 'token-of-the-release';

interface Asked { method: string; url: string; host: string; authorization?: string; body: Buffer; at: number }
type Answer = [status: number, body?: unknown];

/** The fake platform: what it was asked, and what it answers, by `METHOD /path`. Its routes but those of its login and what
 * anyone may see want Mia's token; the release's, the release's token. At /github/token of the issuer, another server, GitHub
 * gives the release's job its token. Both write down what they are asked in one list. */
let asked: Asked[] = [];
let answers: Record<string, Answer | ((body: Record<string, unknown>) => Answer)> = {};
let server: Server, address = '', issuer: Server, issuerAddress = '';
/** Where the fake platform sends every request on to, if anywhere. */
let redirected: string | undefined;

const MIA = { name: 'Mia', author: 'mia', agreed: true };

/** A project with the meadow stage, whose tests pass or fail. */
const project = (passes: boolean) => folderOf({
  'package.json': JSON.stringify({ name: 'meadows', private: true, scripts: { test: `node -e "console.log('meadow tested'); process.exit(${passes ? 0 : 1})"` } }),
  'stages/meadow/stage.ts': MEADOW,
});
/** The meadow stage of a project whose tests pass. */
const meadow = () => join(project(true), 'stages', 'meadow');

const PENDING: Answer = [400, { error: 'authorization_pending', error_description: 'Authorization pending' }];
const GRANTED: Answer = [200, { access_token: TOKEN, token_type: 'Bearer', expires_in: 2592000, scope: '' }];

/** Answers the device's asking for its token with these, one after the other, the last one from then on. */
const polls = (...said: Answer[]) => (body: Record<string, unknown>): Answer =>
  body.device_code !== DEVICE || body.client_id !== 'jacklings' || body.grant_type !== 'urn:ietf:params:oauth:grant-type:device_code'
    ? [400, { error: 'invalid_grant', error_description: 'Invalid device code' }]
    : said.length > 1 ? said.shift()! : said[0]!;

function reset(more: typeof answers = {}): void {
  asked = [];
  answers = {
    'POST /api/auth/device/code': [200, { device_code: DEVICE, user_code: 'ABCD-1234', verification_uri: `${address}/device`, verification_uri_complete: `${address}/device?user_code=ABCD-1234`, expires_in: 600, interval: 0.01 }],
    'POST /api/auth/device/token': polls(GRANTED),
    'GET /api/me': [200, MIA],
    'POST /api/auth/sign-out': [200, { success: true }],
    ...more,
  };
}

/** A server on this computer that writes down what it is asked, and answers as `answering` says. */
async function listening(answering: (request: IncomingMessage, body: Buffer) => Answer, sends = () => redirected): Promise<[Server, string]> {
  const made = createServer((request: IncomingMessage, answer) => {
    const parts: Buffer[] = [];
    request.on('data', part => parts.push(part));
    request.on('end', () => {
      const { authorization } = request.headers, body = Buffer.concat(parts);
      asked.push({ method: request.method!, url: request.url!, host: request.headers.host!, ...authorization && { authorization }, body, at: Date.now() });
      const [status, said] = answering(request, body), to = sends();
      const file = Buffer.isBuffer(said);
      answer.writeHead(status, { 'Content-Type': file ? 'application/octet-stream' : 'application/json', ...to && { Location: to } }).end(file ? said : said === undefined ? '' : JSON.stringify(said));
    });
  });
  await new Promise<void>(done => made.listen(0, '127.0.0.1', done));
  return [made, `http://127.0.0.1:${(made.address() as { port: number }).port}`];
}

before(async () => {
  [server, address] = await listening(({ method, url, headers: { authorization, 'content-type': type } }, body) => {
    const route = `${method} ${url}`, found = answers[route], json = type === 'application/json' ? JSON.parse(body.toString() || '{}') as Record<string, unknown> : {};
    const wanted = route === 'POST /api/release' ? `Bearer ${OIDC}` : /^(POST \/api\/auth\/|GET \/api\/(stages|lenses|jackpacks)\/)/.test(route) ? authorization : `Bearer ${TOKEN}`;
    return authorization !== wanted ? [401, { error: 'Not logged in.' }] : typeof found === 'function' ? found(json) : found ?? [404, { error: 'There is none.' }];
  });
  [issuer, issuerAddress] = await listening(({ url, headers: { authorization } }) => github(new URL(url!, issuerAddress), authorization), () => undefined);
});

after(() => { server.close(); issuer.close(); });

/** GitHub, giving the release its token for the platform it names as the audience. */
const github = (url: URL, authorization: string | undefined): Answer =>
  url.pathname === '/github/token' && authorization === `bearer ${REQUEST}` && url.searchParams.get('api-version') === '2.0' && url.searchParams.get('audience') === address
    ? [200, { count: 1, value: OIDC }] : [403, { message: 'No token.' }];

/** `jacklings` run in a home, not on a terminal, against the fake platform, unless `platform` names another, with `more` in its environment. */
function jacklings(home: string, args: string[], platform = address, more: NodeJS.ProcessEnv = {}): Promise<{ code: number; said: string }> {
  const env: NodeJS.ProcessEnv = { ...process.env, JACKLINGS_HOME: home, JACKLINGS_PLATFORM: platform };
  for (const name of Object.values(TOKEN_REQUEST)) delete env[name];
  Object.assign(env, more);
  return new Promise(done => execFile(process.execPath, [CLI, ...args], { env, timeout: 120_000 }, (error, stdout, stderr) =>
    done({ code: error ? Number(error.code ?? 1) : 0, said: `${stdout}${stderr}` })));
}

const freshHome = () => mkdtempSync(join(tmpdir(), 'jacklings-'));

/** A home logged in as Mia to the fake platform, or with a token it no longer takes. */
function loggedInHome(token = TOKEN): string {
  const home = freshHome();
  writeFileSync(homeAt(home).platformToken, JSON.stringify({ address, token }), { mode: 0o600 });
  return home;
}

const bearers = () => asked.map(one => one.authorization).filter(said => said?.startsWith('Bearer '));

test('login waits until the person lets it in, keeps the token for the platform only, and whoami says the name; the device code is never shown, and the page holds no code', async () => {
  reset({ 'POST /api/auth/device/token': polls(PENDING, PENDING, GRANTED) });
  const home = freshHome(), { code, said } = await jacklings(home, ['login', '--no-open']);
  assert.equal(code, 0, said);
  assert.match(said, /^Open http:\/\/127\.0\.0\.1:\d+\/device\nType this code there: ABCD-1234$/m);
  assert.doesNotMatch(said, /user_code=/);
  assert.match(said, /Logged in as Mia\./);
  assert.doesNotMatch(said, new RegExp(`${TOKEN}|${DEVICE}`));
  const file = homeAt(home).platformToken;
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { address, token: TOKEN });
  assert.ok(!readFileSync(file, 'utf8').includes(DEVICE));
  assert.deepEqual(asked.map(one => [one.method, one.url, one.authorization]), [
    ['POST', '/api/auth/device/code', undefined], ...Array(3).fill(['POST', '/api/auth/device/token', undefined]), ['GET', '/api/me', `Bearer ${TOKEN}`],
  ]);
  assert.deepEqual(JSON.parse(asked[0]!.body.toString()), { client_id: 'jacklings' });

  reset();
  assert.equal((await jacklings(home, ['whoami'])).said.trim(), `Mia (mia), on ${new URL(address).host}`);
  assert.deepEqual(bearers(), [`Bearer ${TOKEN}`]);

  reset({ 'GET /api/me': [200, { ...MIA, author: null }] });
  assert.equal((await jacklings(home, ['whoami'])).said.trim(), `Mia, on ${new URL(address).host}`);
});

test('the platform saying to slow down makes the device wait 5 seconds more between askings', async () => {
  reset({ 'POST /api/auth/device/token': polls([400, { error: 'slow_down', error_description: 'Polling too frequently' }], GRANTED) });
  const { code, said } = await jacklings(freshHome(), ['login', '--no-open']);
  assert.equal(code, 0, said);
  const [first, second] = asked.filter(one => one.url === '/api/auth/device/token');
  assert.ok(second!.at - first!.at >= 5000, `${second!.at - first!.at} ms`);
});

test('a code expired, refused or unknown ends the login with what the platform says, and keeps nothing', async () => {
  for (const [answer, why] of [
    [[400, { error: 'expired_token', error_description: 'Device code has expired' }], /^Device code has expired$/m],
    [[400, { error: 'access_denied', error_description: 'Access denied' }], /^Access denied$/m],
    [[400, { error: 'invalid_request', message: 'Invalid client' }], /^Invalid client$/m],
  ] as [Answer, RegExp][]) {
    reset({ 'POST /api/auth/device/token': polls(PENDING, answer) });
    const home = freshHome(), { code, said } = await jacklings(home, ['login', '--no-open']);
    assert.equal(code, 1);
    assert.match(said, why);
    assert.doesNotMatch(said, new RegExp(DEVICE));
    assert.ok(!existsSync(homeAt(home).platformToken));
  }
  reset({
    'POST /api/auth/device/code': [200, { device_code: DEVICE, user_code: 'ABCD-1234', verification_uri: `${address}/device`, verification_uri_complete: `${address}/device?user_code=ABCD-1234`, expires_in: 0.05, interval: 0.01 }],
    'POST /api/auth/device/token': polls(PENDING),
  });
  const { code, said } = await jacklings(freshHome(), ['login', '--no-open']);
  assert.equal(code, 1);
  assert.match(said, /^The code ABCD-1234 expired before this computer was let in\.$/m);
});

test('a token the platform no longer takes is said, deleted, and the login offered', async () => {
  reset();
  const home = loggedInHome('token-gone'), { code, said } = await jacklings(home, ['whoami']);
  assert.equal(code, 0, said);
  assert.equal(said, `The login kept for ${new URL(address).host} is no longer good: it is deleted.\nNobody is logged in to ${new URL(address).host}.\n`);
  assert.ok(!existsSync(homeAt(home).platformToken));

  reset();
  const published = await jacklings(loggedInHome('token-gone'), ['publish', meadow()]);
  assert.equal(published.code, 1);
  assert.match(published.said, /is no longer good: it is deleted\.\nFirst: {2}jacklings login/);
  assert.deepEqual(asked.map(one => one.url), ['/api/me']);
});

test('logout ends the login on the platform and deletes the token; one the platform cannot be reached for is deleted too, and said so', async () => {
  reset();
  const home = loggedInHome(), { code, said } = await jacklings(home, ['logout']);
  assert.equal(code, 0, said);
  assert.match(said, /Logged out\./);
  assert.deepEqual(asked.map(one => [one.method, one.url, one.authorization]), [['POST', '/api/auth/sign-out', `Bearer ${TOKEN}`]]);
  assert.ok(!existsSync(homeAt(home).platformToken));
  assert.match((await jacklings(home, ['whoami'])).said, /Nobody is logged in/);

  const gone = loggedInHome();
  writeFileSync(homeAt(gone).platformToken, JSON.stringify({ address: 'http://127.0.0.1:9', token: TOKEN }));
  const offline = await jacklings(gone, ['logout'], 'http://127.0.0.1:9');
  assert.match(offline.said, /The platform at http:\/\/127\.0\.0\.1:9 cannot be reached\. The login is deleted here, but not ended there\./);
  assert.ok(!existsSync(homeAt(gone).platformToken));
});

test('the token is sent to no other platform than the one it was given by', async () => {
  reset();
  const home = loggedInHome(), other = address.replace('127.0.0.1', 'localhost');
  const { said } = await jacklings(home, ['whoami'], other);
  assert.match(said, /Nobody is logged in to localhost:/);
  const published = await jacklings(home, ['publish', meadow()], other);
  assert.match(published.said, /First: {2}jacklings login/);
  assert.deepEqual(bearers(), []);
});

test('a platform that sends a request on to another address is not followed: the token goes nowhere else', async () => {
  const elsewhere: Asked[] = [];
  const other = createServer((request, answer) => {
    elsewhere.push({ method: request.method!, url: request.url!, host: request.headers.host!, body: Buffer.alloc(0), at: Date.now() });
    answer.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(MIA));
  });
  await new Promise<void>(done => other.listen(0, '127.0.0.1', done));
  try {
    const there = `http://localhost:${(other.address() as { port: number }).port}/api/me`;
    reset({ 'GET /api/me': [307, undefined] });
    redirected = there;
    const { code, said } = await jacklings(loggedInHome(), ['whoami']);
    assert.equal(code, 1);
    assert.match(said, new RegExp(`sends /api/me on to ${there}: that is not followed, so that the token goes nowhere else\\.`));
    assert.deepEqual(elsewhere, []);
  } finally {
    redirected = undefined;
    other.close();
  }
});

test('a platform is asked over https only, but on this computer', async () => {
  reset();
  const { code, said } = await jacklings(loggedInHome(), ['whoami'], 'http://platform.example');
  assert.equal(code, 1);
  assert.match(said, /^The platform's address http:\/\/platform\.example is not https: the token is only sent over https, or to this computer\.$/m);
  assert.doesNotMatch(said, /    at /);
  assert.deepEqual(asked, []);
});

test('not logged in, and not on a terminal, publish says to log in first', async () => {
  reset();
  const { code, said } = await jacklings(freshHome(), ['publish', meadow()]);
  assert.equal(code, 1);
  assert.match(said, /First: {2}jacklings login/);
  assert.deepEqual(asked, []);
});

test('a refusal of the platform is said in its words', async () => {
  reset({ 'POST /api/stages': [403, { error: 'You may not publish as mia.' }] });
  const { code, said } = await jacklings(loggedInHome(), ['publish', meadow()]);
  assert.equal(code, 1);
  assert.match(said, /^You may not publish as mia\.$/m);
});

test('one who has not agreed to the terms or chosen a name is sent to the platform first', async () => {
  reset({ 'GET /api/me': [200, { ...MIA, author: null }] });
  const folder = meadow();
  assert.match((await jacklings(loggedInHome(), ['publish', folder])).said, new RegExp(`Choose the name your stages are called by first: {2}${address}/connect`));
  reset({ 'GET /api/me': [200, { ...MIA, agreed: false }] });
  assert.match((await jacklings(loggedInHome(), ['publish', folder])).said, new RegExp(`Agree to the terms first: {2}${address}/connect`));
});


test('publish of a stage runs the project\'s tests, then uploads it under the author the platform gives, as the next version', async () => {
  reset({ 'GET /api/stages/mia/meadow': [200, { version: 2 }], 'POST /api/stages': [201, { id: 'mia/meadow', version: 3, url: `${address}/stages/mia/meadow/3` }] });
  const folder = meadow();
  const dry = await jacklings(loggedInHome(), ['publish', folder, '--dry-run']);
  assert.equal(dry.code, 0, dry.said);
  assert.match(dry.said, /The tests pass\./);
  assert.match(dry.said, /The stage mia\/meadow v3, \d+ bytes: "Meadow"/);
  assert.match(dry.said, /Nothing is uploaded/);
  assert.match(dry.said, /\nIt carries:\n {2}rules +the built code, \d+ bytes\n(?: {2}(?:looks|preview) +its looks, \d+ bytes\n)* {2}card +its card and what it is made of, \d+ bytes\n {2}manifest +its card and what it is made of, \d+ bytes\nNothing is uploaded/);
  assert.ok(!asked.some(one => one.method === 'POST'), 'a dry run uploads nothing');

  reset({ 'GET /api/stages/mia/meadow': [200, { version: 2 }], 'POST /api/stages': [201, { id: 'mia/meadow', version: 3, url: `${address}/stages/mia/meadow/3` }] });
  const { code, said } = await jacklings(loggedInHome(), ['publish', folder]);
  assert.equal(code, 0, said);
  assert.match(said, new RegExp(`Uploaded: ${address}/stages/mia/meadow/3`));
  const upload = asked.find(one => one.method === 'POST')!;
  assert.equal(upload.url, '/api/stages');
  assert.equal(upload.authorization, `Bearer ${TOKEN}`);
  const file = JSON.parse(gunzipSync(upload.body).toString()) as { manifest: { id: string; version: number } };
  assert.deepEqual([file.manifest.id, file.manifest.version], ['mia/meadow', 3]);
});

test('publish of a project that is no JackPack says to publish a stage or lens folder in it', async () => {
  reset();
  const folder = project(true), { code, said } = await jacklings(loggedInHome(), ['publish', folder]);
  assert.equal(code, 1);
  assert.match(said, /holds no stage or lens, and is no JackPack \(its package\.json would list its traits under "jacklings": \{ "traits": \[\] \}\): publish a stage or lens folder, e\.g\. .*stages\/meadow\.$/m);
  assert.ok(!asked.some(one => one.method === 'POST'));
});

test('a project without a test script is published without tests, and says so', async () => {
  reset();
  const folder = folderOf({ 'package.json': '{}', 'stages/meadow/stage.ts': MEADOW });
  const { code, said } = await jacklings(loggedInHome(), ['publish', join(folder, 'stages', 'meadow'), '--dry-run']);
  assert.equal(code, 0, said);
  assert.match(said, /^No tests ran: .* has no test script\.$/m);
});

test('a stage new to the platform is version 1', async () => {
  reset();
  const { said } = await jacklings(loggedInHome(), ['publish', meadow(), '--dry-run']);
  assert.match(said, /The stage mia\/meadow v1,/);
});

test('what is built with the SDK of a checkout is not published live', async () => {
  const folder = project(true), stage = join(folder, 'stages', 'meadow'), sdk = join(folder, 'node_modules', '@jacklings', 'stage');
  mkdirSync(sdk, { recursive: true });
  writeFileSync(join(sdk, 'package.json'), JSON.stringify({ name: '@jacklings/stage', version: '0.2.1', checkout: true }));
  const upload = () => assert.fail('It is uploaded.');
  await assert.rejects(publish(stage, { publisher: async () => ({ at: { address: 'https://jacklings.ai' }, author: 'mia', upload }), say: () => {} }), /has the SDK of a checkout, which is not released/);
});

test('publish refuses when the project\'s tests fail, with what they said, and uploads nothing', async () => {
  reset();
  const { code, said } = await jacklings(loggedInHome(), ['publish', join(project(false), 'stages', 'meadow')]);
  assert.equal(code, 1);
  assert.match(said, /meadow tested/);
  assert.match(said, /The tests fail: nothing is published\./);
  assert.ok(!asked.some(one => one.method === 'POST'));
});

test('what is built here as local\'s is published under the author the platform gives, by its folder\'s name; a stage in no project too, untested', async () => {
  reset();
  const lone = folderOf({ 'stage.ts': MEADOW }), name = lone.split('/').at(-1)!.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const { code, said } = await jacklings(loggedInHome(), ['publish', lone, '--dry-run']);
  assert.equal(code, 0, said);
  assert.match(said, /^No tests ran: .* is in no project/m);
  assert.match(said, new RegExp(`^The stage mia/${name} v1,`, 'm'));
  assert.deepEqual(asked.map(one => one.url), ['/api/me', `/api/stages/mia/${name}`], 'the latest of the id it is published under is asked');
});

/** A JackPack's trait, made as the SDK makes one. */
const FARMING = `export const field = Object.defineProperties(() => made, { name: { value: 'field' }, kind: { value: 'thing' }, about: { value: 'A field.' } });
const made = { kind: 'thing', name: 'field', about: 'A field.', brings: [], maker: field };
`;
const jackpack = (name: string) => join(folderOf({
  'package.json': JSON.stringify({ name: 'farms' }),
  'jackpacks/farming/package.json': JSON.stringify({ name, description: 'Fields.', type: 'module', exports: { '.': './index.js' }, jacklings: { traits: [] } }),
  'jackpacks/farming/index.js': FARMING,
}), 'jackpacks', 'farming');

const lensFolder = () => join(folderOf({
  'package.json': JSON.stringify({ name: 'looks', private: true }),
  'lenses/count/lens.ts': `import { lens } from '@jacklings/lens';\nexport default lens({ title: 'Count', about: 'Counts the lines.', makes: ['table'], make: ({ scene }) => ({ table: { title: 'Lines', columns: ['lines'], rows: [[String(scene.record.length)]] } }) });\n`,
}), 'lenses', 'count');

test('a dry run says what the file of a lens and of a JackPack carries', async () => {
  reset();
  assert.match((await jacklings(loggedInHome(), ['publish', lensFolder(), '--dry-run'])).said, /\nIt carries:\n {2}rules +the built code, \d+ bytes\n {2}card [^\n]+\n {2}manifest [^\n]+\nNothing is uploaded/);
  assert.match((await jacklings(loggedInHome(), ['publish', jackpack('@mia/farming'), '--dry-run'])).said,
    /\nIt carries:\n {2}dist\/index\.js +the built code, \d+ bytes\n {2}dist\/index\.d\.ts +its types, \d+ bytes\n {2}package\.json +its card and what it is made of, \d+ bytes\nNothing is uploaded/);
});

test('publish of a JackPack uploads its .jackpack to the JackPacks of the library, under the name and version it gives', async () => {
  reset({ 'GET /api/jackpacks/@mia/farming': [200, { version: 2 }], 'POST /api/jackpacks': [201, { id: '@mia/farming', version: 3, url: `${address}/jackpacks/@mia/farming/3` }] });
  const { code, said } = await jacklings(loggedInHome(), ['publish', jackpack('@mia/farming')]);
  assert.equal(code, 0, said);
  assert.match(said, /No tests ran: .* has no test script\./);
  assert.match(said, /The JackPack @mia\/farming v3, \d+ bytes: "@mia\/farming", with thing field$/m);
  assert.match(said, /Uploaded: /);
  const upload = asked.find(one => one.method === 'POST')!;
  assert.equal(upload.url, '/api/jackpacks');
  assert.equal((await jackpackOf(new Blob([new Uint8Array(upload.body)]))).version, 3, 'as the next version there, like a stage');

  reset();
  const unscoped = await jacklings(loggedInHome(), ['publish', jackpack('farming')]);
  assert.equal(unscoped.code, 1);
  assert.match(unscoped.said, /^farming: a JackPack is called by its author.s scope, mia: name it @mia\/farming in its package\.json\.$/m);
  assert.ok(!asked.some(one => one.method === 'POST'));
});

test('a JackPack keeps its own name: --author is refused for it, --version packs it as that version', async () => {
  const { code, said } = await jacklings(freshHome(), ['pack', jackpack('@mia/farming'), '--author', 'mia']);
  assert.deepEqual([code, said], [1, `${OWN_NAME}\n`]);
  const out = join(mkdtempSync(join(tmpdir(), 'packed-')), 'farming.jackpack'), packed = await jacklings(freshHome(), ['pack', jackpack('@mia/farming'), '--version', '2', '--out', out]);
  assert.equal(packed.code, 0, packed.said);
  assert.equal((await jackpackOf(new Blob([readFileSync(out)]))).version, 2);
});

test('a JackPack is published under the scope of the author one publishes as, else nothing is uploaded', async () => {
  reset();
  const { code, said } = await jacklings(loggedInHome(), ['publish', jackpack('@jacklings/farming')]);
  assert.equal(code, 1);
  assert.match(said, /^@jacklings\/farming: a JackPack is called by its author's scope, mia: name it @mia\/farming in its package\.json\.$/m);
  assert.ok(!asked.some(one => one.method === 'POST'));
});

/** The environment of the release's job, which may ask GitHub for its token. */
const RELEASE_JOB = () => ({ [TOKEN_REQUEST.url]: `${issuerAddress}/github/token?api-version=2.0`, [TOKEN_REQUEST.token]: REQUEST });
const PUBLIC: Answer = [201, { shelf: 'stage', id: 'jacklings/meadow', version: 3, url: 'https://platform.example/stages/jacklings/meadow/3' }];
const released = () => join(project(true), 'stages', 'meadow');

test('a JackPack written under any scope is published only under the scope of who publishes it: the release\'s too; one the platform has already is said so', async () => {
  reset();
  const unscoped = await jacklings(freshHome(), ['publish', jackpack('@mia/farming'), '--release', 'jacklings'], address, RELEASE_JOB());
  assert.equal(unscoped.code, 1);
  assert.match(unscoped.said, /^@mia\/farming: a JackPack is called by its author's scope, jacklings: name it @jacklings\/farming in its package\.json\.$/m);
  assert.ok(!asked.some(one => one.method === 'POST'));

  const there = { shelf: 'jackpack', id: '@jacklings/farming', version: 1, url: 'https://platform.example/jackpacks/@jacklings/farming/1' };
  for (const [status, said] of [[201, /Uploaded: https:\/\/platform\.example\/jackpacks\/@jacklings\/farming\/1\n$/], [200, /\n@jacklings\/farming is already there as v1\.\n$/]] as const) {
    reset({ 'POST /api/release': [status, there] });
    const published = await jacklings(freshHome(), ['publish', jackpack('@jacklings/farming'), '--release', 'jacklings'], address, RELEASE_JOB());
    assert.equal(published.code, 0, published.said);
    assert.match(published.said, said);
  }
});

test('publish --release runs only where a release token can be asked for: elsewhere it refuses before anything', async () => {
  reset();
  const { code, said } = await jacklings(loggedInHome(), ['publish', released(), '--release', 'jacklings']);
  assert.equal(code, 1);
  assert.equal(said, '--release runs only where a release token can be asked for: what you write, you publish without it.\n');
  assert.deepEqual(asked, []);
});

test('publish --release runs the tests, which do not see what GitHub is asked with, then uploads under the author it is given, the next version, with the token GitHub gives for the platform, to the release only; what the platform has already it answers with 200, said so; each upload asks its own token', async () => {
  reset({ 'GET /api/stages/jacklings/meadow': [200, { version: 2 }], 'POST /api/release': PUBLIC });
  const folder = folderOf({
    'package.json': JSON.stringify({ name: 'meadows', private: true, scripts: { test: `node -e "process.exit(process.env.${TOKEN_REQUEST.token} ? 1 : 0)"` } }),
    'stages/meadow/stage.ts': MEADOW,
  });
  const home = loggedInHome(), { code, said } = await jacklings(home, ['publish', join(folder, 'stages', 'meadow'), '--release', 'jacklings'], address, RELEASE_JOB());
  assert.equal(code, 0, said);
  assert.match(said, /The stage jacklings\/meadow v3, \d+ bytes: "Meadow".*\nnpm test in .*\nThe tests pass\./);
  assert.match(said, /Uploaded: https:\/\/platform\.example\/stages\/jacklings\/meadow\/3/);
  assert.doesNotMatch(said, new RegExp(`${OIDC}|${REQUEST}`));
  const [platform, tokens] = [address, issuerAddress].map(one => new URL(one).host);
  assert.deepEqual(asked.map(one => [one.host, one.method, one.url.replace(/\?.*/, ''), one.authorization]), [
    [platform, 'GET', '/api/stages/jacklings/meadow', undefined], [platform, 'GET', '/api/stages/jacklings/meadow/2/file', undefined], [tokens, 'GET', '/github/token', `bearer ${REQUEST}`], [platform, 'POST', '/api/release', `Bearer ${OIDC}`],
  ], 'the login kept here is not used, the token is asked of the issuer for the platform, and goes to the release only');
  assert.equal(new URL(asked[2]!.url, issuerAddress).searchParams.get('audience'), address);
  const file = JSON.parse(gunzipSync(asked.at(-1)!.body).toString()) as { manifest: { id: string; version: number } };
  assert.deepEqual([file.manifest.id, file.manifest.version], ['jacklings/meadow', 3]);
  assert.ok(!readFileSync(homeAt(home).platformToken, 'utf8').includes(OIDC), 'the release token is kept nowhere');

  reset({ 'GET /api/stages/jacklings/meadow': [200, { version: 2 }], 'POST /api/release': [200, PUBLIC[1]] });
  const again = await jacklings(home, ['publish', join(folder, 'stages', 'meadow'), '--release', 'jacklings'], address, RELEASE_JOB());
  assert.equal(again.code, 0, again.said);
  assert.match(again.said, /\njacklings\/meadow is already there as v3\.\n$/, 'what the platform has already, it answers with 200');
  assert.deepEqual(asked.map(one => one.url.replace(/\?.*/, '')), ['/api/stages/jacklings/meadow', '/api/stages/jacklings/meadow/2/file', '/github/token', '/api/release'], 'a token is asked for each upload');
});

test('publish --release needs an author; what it may publish, the platform says', async () => {
  for (const [args, why] of [[['--release'], '--release of jacklings publish needs a value:  --release author'], [['--release', 'Jacklings'], 'An author is called in small letters, digits and hyphens, and not "local".']] as const) {
    reset();
    const { code, said } = await jacklings(freshHome(), ['publish', released(), ...args], address, RELEASE_JOB());
    assert.deepEqual([code, said], [1, `${why}\n`]);
    assert.deepEqual(asked, []);
  }

  reset({ 'POST /api/release': [403, { error: 'The release publishes only what comes with Jacklings: this is mia/meadow.' }] });
  const other = await jacklings(freshHome(), ['publish', released(), '--release', 'mia'], address, RELEASE_JOB());
  assert.equal(other.code, 1);
  assert.match(other.said, /^The release publishes only what comes with Jacklings: this is mia\/meadow\.$/m);
});

test('publish --release says every refusal in the platform\'s words, a version there already too, and keeps a login kept here', async () => {
  for (const [status, error] of [
    [401, 'This release token is not valid: expired'],
    [403, 'This token is not from the Jacklings release: its ref differs.'],
    [409, 'Version 3 of jacklings/meadow is here already: publish a newer one.'],
  ] as const) {
    reset({ 'POST /api/release': [status, { error }] });
    const home = loggedInHome(), { code, said } = await jacklings(home, ['publish', released(), '--release', 'jacklings'], address, RELEASE_JOB());
    assert.equal(code, 1);
    assert.ok(said.endsWith(`${error}\n`), said);
    assert.ok(existsSync(homeAt(home).platformToken), 'a login kept here stays');
  }

  reset();
  const refused = await jacklings(freshHome(), ['publish', released(), '--release', 'jacklings'], address, { ...RELEASE_JOB(), [TOKEN_REQUEST.token]: 'request-gone' });
  assert.equal(refused.code, 1);
  assert.match(refused.said, /^GitHub gave no token for the release: it answered 403\.$/m);
  assert.ok(!asked.some(one => one.method === 'POST'));
});

test('a token the platform no longer takes for an upload is said, and deleted', async () => {
  reset({ 'POST /api/stages': [401, { error: 'Not logged in.' }] });
  const home = loggedInHome(), { code, said } = await jacklings(home, ['publish', meadow()]);
  assert.equal(code, 1);
  assert.match(said, /is no longer good: it is deleted\.$/m);
  assert.ok(!existsSync(homeAt(home).platformToken));
});

/** What the platform keeps of an upload: its row, and its file. */
const kept = (upload: Buffer, version: number): { row: Answer; file: Answer } => ({ row: [200, { version }], file: [200, upload] });

test('publish sends nothing where the newest version there is what it would send, apart from its version, and says so; asked with the login, as the upload is', async () => {
  const folder = meadow(), home = loggedInHome(), url = (version: number) => `${address}/stages/mia/meadow/${version}`;
  reset({ 'POST /api/stages': [201, { id: 'mia/meadow', version: 1, url: url(1) }] });
  assert.equal((await jacklings(home, ['publish', folder])).code, 0);
  const first = asked.find(one => one.method === 'POST')!.body, there = kept(first, 1);

  reset({ 'GET /api/stages/mia/meadow': there.row, 'GET /api/stages/mia/meadow/1/file': there.file });
  const again = await jacklings(home, ['publish', folder]);
  assert.equal(again.code, 0, again.said);
  assert.equal(again.said, 'mia/meadow is already there as v1.\n', 'nothing to publish, so no tests run');
  assert.deepEqual(asked.map(one => [one.method, one.url, one.authorization]), [
    ['GET', '/api/me', `Bearer ${TOKEN}`], ['GET', '/api/stages/mia/meadow', `Bearer ${TOKEN}`], ['GET', '/api/stages/mia/meadow/1/file', `Bearer ${TOKEN}`],
  ], 'the newest version is seen with the login, and nothing is uploaded');
  const dry = await jacklings(home, ['publish', folder, '--dry-run']);
  assert.equal(dry.said, 'mia/meadow is already there as v1.\n');

  const covered = Buffer.from(await (await toFile({ ...await fromFile(new Blob([new Uint8Array(first)])), card: { ...(await fromFile(new Blob([new Uint8Array(first)]))).card, cover: 'data:image/jpeg;base64,/9j/AA==' } })).arrayBuffer());
  const files: [what: string, file: Answer][] = [['the same rules, another cover', [200, covered]], ['a file the platform no longer has', [404, { error: 'There is no such stage.' }]]];
  for (const [what, file] of files) {
    reset({ 'GET /api/stages/mia/meadow': there.row, 'GET /api/stages/mia/meadow/1/file': file, 'POST /api/stages': [201, { id: 'mia/meadow', version: 2, url: url(2) }] });
    const sent = await jacklings(home, ['publish', folder]);
    assert.equal(sent.code, 0, sent.said);
    const uploads = asked.filter(one => one.method === 'POST');
    assert.equal(uploads.length, 1, what);
    assert.equal((JSON.parse(gunzipSync(uploads[0]!.body).toString()) as { manifest: { version: number } }).manifest.version, 2, what);
  }

  const changed = join(folder, 'stage.ts');
  writeFileSync(changed, readFileSync(changed, 'utf8').replace("title: 'Meadow'", "title: 'Wide meadow'"));
  reset({ 'GET /api/stages/mia/meadow': there.row, 'GET /api/stages/mia/meadow/1/file': there.file, 'POST /api/stages': [201, { id: 'mia/meadow', version: 2, url: url(2) }] });
  const newer = await jacklings(home, ['publish', folder]);
  assert.equal(newer.code, 0, newer.said);
  assert.deepEqual(asked.map(one => [one.method, one.url]), [['GET', '/api/me'], ['GET', '/api/stages/mia/meadow'], ['GET', '/api/stages/mia/meadow/1/file'], ['POST', '/api/stages']], 'other rules: one new version');
});

test('the release sends nothing where the newest version there is what it would send, a lens and a JackPack too', async () => {
  const lens = lensFolder();
  for (const [folder, path] of [[released(), 'stages/jacklings/meadow'], [lens, 'lenses/jacklings/count'], [jackpack('@jacklings/farming'), 'jackpacks/@jacklings/farming']] as const) {
    reset({ 'POST /api/release': PUBLIC });
    assert.equal((await jacklings(freshHome(), ['publish', folder, '--release', 'jacklings'], address, RELEASE_JOB())).code, 0);
    const there = kept(asked.find(one => one.method === 'POST')!.body, 1);
    reset({ [`GET /api/${path}`]: there.row, [`GET /api/${path}/1/file`]: there.file });
    const again = await jacklings(freshHome(), ['publish', folder, '--release', 'jacklings'], address, RELEASE_JOB());
    assert.equal(again.code, 0, again.said);
    assert.match(again.said, new RegExp(`^${path.split('/').slice(1).join('/')} is already there as v1\\.\\n$`));
    assert.deepEqual(asked.map(one => [one.url, one.authorization]), [[`/api/${path}`, undefined], [`/api/${path}/1/file`, undefined]], 'no token is asked, and no login is needed');
  }
});
