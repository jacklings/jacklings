#!/usr/bin/env node
// The `jacklings` command: the AIs of this computer, its stages and lenses, recording a scene, what is made of
// scenes afterwards; and packing and publishing on the platform, which it hands to the packer (@jacklings/pack). What
// each command takes is in HELP below.

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { memberOf, named, type Layer, type Member } from '@jacklings/scene';
import { envForOthers, installs, sandboxReady, writeWhole } from '@jacklings/engine';
import { isAuthorsPack, JACKPACK_EXTENSION, KIND_NAMES, KINDS, WORDS, fromFile, kindOfFile, ofOthers, ownRisk, problemSaid, usual, usualParams, versionSaid, type Problem, type Setting, type Shelf } from '@jacklings/host';
import { CONNECT, described, forget, hostOf, jackpackSaid, loggedIn, loggedOut, me, pack, packSaid, platformOf, projectOf, publish, Refused, releaseOf, uploaded, type Me, type Platform, type Publisher } from '@jacklings/pack';
import { scriptOf, written, type Line, type Phase } from '@jacklings/record';
import { keepKey, setups } from './ais.ts';
import { serve, type Serving } from './api.ts';
import { asked, lent } from './client.ts';
import { homeAt } from './home.ts';
import { installProject, namedOf, usersOf, usesOf, type JackPackChange } from './jackpacks.ts';
import { type Change, type Claim, type FiledAbout } from './library.ts';
import { Recorder, type FromPlatform, type StageListed } from './recorder.ts';
import { filmLayer, type Failed, type Listed, type Working } from './scenes.ts';
import { running, type Running } from './serving.ts';
import { makersOf, startWishOf, type StartWish } from './start.ts';

const home = homeAt();
const open = () => Recorder.open({ home }).catch(notStarted);
/** What `jacklings add` takes. */
const ADDABLE = `<@author/name|file${JACKPACK_EXTENSION}>`;
const FILES = KIND_NAMES.map(kind => KINDS[kind].extension).join('|');

/** By name, the values each option was given: `--name value`, or of a switch, an empty one. */
type Options = Record<string, string[]>;

interface Command {
  /** What it takes besides options, as the help says it. */
  args?: string;
  /** By name, the options it takes: what its value is, as the help says it, or '' for a switch. */
  options?: Record<string, string>;
  about: string;
  run: (args: string[], options: Options) => Promise<void>;
}

function fail(why: string): never {
  console.error(why);
  process.exit(1);
}

/** A recorder that cannot start says why in one line, the last it writes, and exits with 1: the app shows that line. */
const notStarted = (error: Error): never => fail(error.message.replace(/\s*\n\s*/g, ' '));

function valueOf(setting: Setting | undefined, given: string): unknown {
  if (setting?.type === 'number') return Number(given);
  if (setting?.type === 'switch') return given === 'true';
  if (setting?.type === 'choices') return given.split(',').filter(Boolean);
  return given;
}

/** A stage or a lens by its id, or by its name alone where only one is called so. */
function idOf(name: string, ids: string[]): string {
  const found = ids.filter(id => id.split('/').slice(1).join('/') === name);
  return ids.includes(name) || found.length !== 1 ? name : found[0]!;
}

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

/** This home served, at `--port`, PORT or 8765, until this process ends. */
async function served(recorder: Recorder, given: Options): Promise<Serving> {
  const port = Number(given.port?.[0] ?? process.env.PORT ?? 8765);
  const server = await serve(recorder, port).catch((error: NodeJS.ErrnoException) => notStarted(error.code === 'EADDRINUSE'
    ? new Error(`Port ${port} is in use already: give another,  --port N`)
    : error));
  // Scenes are ended first, so that their AIs' processes end too: they would go on costing unnoticed.
  const end = () => {
    server.stop('The recorder was stopped.');
    process.exit(0);
  };
  for (const signal of SIGNALS) process.on(signal, end);
  // The app that started it holds its stdin: however the app ends, even killed, the recorder ends with it.
  if (given['with-parent']) process.stdin.on('end', end).on('close', end).resume();
  return server;
}

/** The makers `--after` names, as one list. */
function afterOf(options: Options): string[] | undefined {
  if (!options.after) return undefined;
  try { return options.after.flatMap(makersOf); } catch (error) { return fail((error as Error).message); }
}

async function serveCommand(_: string[], options: Options): Promise<void> {
  const server = await served(await Recorder.open({ home, after: afterOf(options) ?? [] }).catch(notStarted), options);
  console.log(`The recorder's API listens at http://127.0.0.1:${server.port}/api/   (Ctrl+C to stop)`);
  console.log(`Its token is in ${home.token}.`);
}

function changeSaid(change: Change): void {
  const at = new Date().toLocaleTimeString('en-GB');
  if ('project' in change) return console.log(`${at}  ${change.project} ${change.installed ? change.behind ? 'is installed, older than what there is: jacklings install brings it up to date' : 'is installed' : 'is not installed: jacklings install there'}`);
  const told = String(change.error).replaceAll('\n', '\n    ');
  console.log(`${at}  ${change.state === 'refused' ? `Not taken: ${told}` : `${change.id} ${change.state === 'built' ? 'built' : change.state === 'broken' ? `does not build: ${told}` : 'is gone'}`}`);
}

async function studioCommand([folder]: string[]): Promise<void> {
  const project = folder ? resolve(folder) : projectAt(process.cwd()) ?? fail(`${process.cwd()} is in no project: name the folder,  jacklings studio <folder>`);
  const at: Running = await running(home) ?? fail('No recorder serves this computer: start the Jacklings app (or, without it,  jacklings serve  in another terminal).');
  console.log(`The recorder of this computer serves at http://127.0.0.1:${at.port}/: what is in ${project} is lent to it, and in the app's Studio, while this runs.`);
  const held = await lent(at, [project], changeSaid).catch((error: Error) => fail(error.message));
  for (const signal of SIGNALS) process.on(signal, () => process.exit(0));
  console.log('Every stage and lens in it is built again on every save.   (Ctrl+C to end)');
  await held.gone;
  fail('The recorder stopped.');
}

const POLL = 500;
const nap = (ms: number) => new Promise(done => setTimeout(done, ms));

/** A setup file: what a scene is started with, as the API takes it, its stage named. */
function setupIn(file: string): StartWish {
  try {
    return startWishOf(JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    return fail(`${file}: ${(error as Error).message}`);
  }
}

/** The project a folder is in, if any. */
function projectAt(folder: string): string | null {
  try { return projectOf(folder); } catch { return null; }
}

/** The recorder that serves this home, else one of this command's own, which serves it until the command ends:
 * however it ends, its scenes end first, so that their AIs' processes end too. `own`: whether it is this command's. */
async function recorderAt(): Promise<{ at: Running; own: boolean }> {
  const there = await running(home);
  if (there) return { at: there, own: false };
  const recorder = await Recorder.open({ home }).catch(notStarted);
  const server = await serve(recorder, 0).catch(notStarted);
  process.once('exit', () => server.stop('The recorder was stopped.'));
  return { at: { port: server.port, pid: process.pid, token: readFileSync(home.token, 'utf8').trim() }, own: true };
}

/** Waits until the starter set was tried, at the first start of all, and says why where it could not be fetched. */
async function starterSetHere(at: Running): Promise<void> {
  const asks = () => asked<FromPlatform>(at, '/api/from-platform').catch(failed);
  let set = await asks();
  if (!set.starterSet && !set.error) console.error('Fetching the stages and lenses Jacklings starts with …');
  for (; !set.starterSet && !set.error; set = await asks()) await nap(POLL);
  if (!set.starterSet) console.error(`${set.error} To try now: check your connection, and run this again.`);
}

/** A project lent while this runs; what does not build is said. */
async function lentWhileRunning(at: Running, project: string | null): Promise<void> {
  if (project) await lent(at, [project], change => ('project' in change ? !change.installed || change.behind : change.error) && changeSaid(change)).catch((error: Error) => fail(error.message));
}

/** The recorder that serves this home, else one of this command's own, with the project this runs in lent to it. */
async function recorderHere(): Promise<Running> {
  const { at } = await recorderAt();
  await lentWhileRunning(at, projectAt(process.cwd()));
  return at;
}

async function recordCommand([named]: string[], given: Options): Promise<void> {
  if (!named) fail('Which stage, or which setup file?  jacklings record <stage|setup.json>');
  const { at, own } = await recorderAt(), ask = <Answer>(path: string, body?: unknown) => asked<Answer>(at, path, body).catch((error: Error) => fail(error.message));
  let scene: string | undefined, phases: Phase[] = [], read = 0, recorded = false, stopping = false;
  const stop = () => (scene ? asked(at, `/api/scenes/${scene}/stop`, {}).catch(() => {}) : undefined);
  // Ends now what this command began: its scene, on a recorder of its own with the recorder.
  const quit = async () => {
    if (!own && !recorded) await stop();
    process.exit(1);
  };
  for (const signal of SIGNALS) {
    process.on(signal, () => {
      if (signal !== 'SIGINT' || !scene || stopping || recorded) return void quit();
      stopping = true;
      console.log('The scene is stopped: what follows its end runs.   (Ctrl+C again to end it all now)');
      void stop();
    });
  }
  const file = named.endsWith('.json') ? resolve(named) : null;
  await lentWhileRunning(at, (file && projectAt(dirname(file))) ?? projectAt(process.cwd()));
  const setup = file ? setupIn(named) : { stage: named };
  const listed = async () => (await ask<{ id: string }[]>('/api/stages')).map(one => one.id);
  let ids = await listed();
  if (!ids.includes(idOf(setup.stage, ids))) {
    await starterSetHere(at);
    ids = await listed();
  }
  const id = idOf(setup.stage, ids);
  if (!ids.includes(id)) fail(ids.length ? `Which stage? One of: ${ids.join(', ')}` : `There is no stage here yet, so not ${setup.stage} either.`);
  const stage = await ask<StageListed>(`/api/stages/${id}`), usually = usualParams(stage, ''), model = given.model?.[0];
  // A flag changes what the setup gives, or else what is usual.
  const set = (given.set ?? []).map(pair => [pair.split('=')[0]!, pair.slice(pair.indexOf('=') + 1)] as const);
  const settings = set.length ? { ...setup.settings ?? usually.settings, ...Object.fromEntries(set.map(([key, value]) => [key, valueOf(stage.settings[key], value)])) } : setup.settings;
  const cast = model ? (setup.cast ?? usually.cast).map(one => ({ ...one, model })) : setup.cast;
  const minutes = given.minutes ? Number(given.minutes[0]) : setup.minutes, after = afterOf(given) ?? setup.after;
  const params: StartWish = { ...setup, stage: id, ...settings && { settings }, ...cast && { cast }, ...minutes !== undefined && { minutes }, ...after && { after } };

  const { problems } = await ask<{ problems: Problem[] }>(`/api/stages/${id}?params=${encodeURIComponent(JSON.stringify(params))}`);
  if (problems.length) fail(problems.map(problemSaid).join('\n'));
  scene = (await ask<{ id: string }>('/api/scenes', params)).id;
  for (;;) {
    const { about, jacklings, record } = await ask<{ about: Listed; jacklings: Member[]; record: Line[] }>(`/api/scenes/${scene}?from=${read}`);
    if (record[0]?.type === 'start') phases = record[0].phases;
    for (const line of record) console.log(written({ ...scriptOf([line], phases)[0]!, number: read++ }, who => memberOf(jacklings, who).name));
    if (!recorded && about.state !== 'recording') {
      recorded = true;
      console.log(`The record is in ${join(home.scenes, scene)}`);
      if (given['no-wait']) return process.exit(0);
      console.log(params.lenses?.length || params.after?.length ? 'Running what follows it …' : 'Nothing was asked to follow it: --after review,jacklings/film asks for the review and the film.');
    }
    if (about.state === 'done') break;
    await nap(POLL);
  }
  const { layers, failed } = await ask<Made>(`/api/scenes/${scene}/layers`);
  for (const layer of layers) layerSaid(layer);
  for (const one of failed) failedSaid(one);
  process.exit(0);
}

/** What the lenses made of a scene, and what they did not, and why. */
interface Made { layers: Layer[]; failed: Failed[]; working: Working | null }

const failedSaid = ({ lens, why }: Failed): void => console.log(`${lens} made nothing: ${why}`);

function layerSaid(layer: Layer): void {
  console.log(`${layer.lens}:`);
  const { words, behaviours, marks, film, table, gists } = layer.shows;
  if (words) console.log([words.name && `"${words.name}"`, words.teaser, words.summary].filter(Boolean).join(': '));
  if (behaviours) for (const one of behaviours) console.log(`- jackling ${one.jackling} ${one.what} [${one.steps.join(', ')}]`);
  if (marks) for (const mark of marks) console.log(`- ${[mark.jackling !== undefined && `jackling ${mark.jackling}`, mark.text].filter(Boolean).join(': ')} [${mark.steps.join(', ')}]`);
  if (film) console.log(`A film: "${film.title ?? 'No title'}", ${film.shots.length} shots.`);
  if (table) for (const row of [[table.title], table.columns, ...table.rows]) console.log(row.join('\t'));
  if (gists) console.log(`${Object.keys(gists).length} lines of the record in a few words.`);
}

async function lensCommand([named = '', id = '', ...focus]: string[], given: Options): Promise<void> {
  const [model] = given.model ?? [];
  if (!model) fail('Which AI runs it?  jacklings lens <lens> <id> --model <ai>/<model> [what it should focus on]');
  const at = await recorderHere(), ask = <Answer>(path: string, body?: unknown) => asked<Answer>(at, path, body).catch(failed);
  const lens = idOf(named, (await ask<FiledAbout[]>('/api/lenses')).map(one => one.id));
  if (!(await ask<Listed[]>('/api/scenes')).some(scene => scene.id === id)) fail(`There is no scene "${id}" in ${home.scenes}. See: jacklings scenes`);
  await asked(at, `/api/scenes/${id}/lenses`, { lens, model, ...focus.length && { focus: focus.join(' ') } }).catch((error: Error) => fail(`It could not be made: ${error.message}`));
  let made = await ask<Made>(`/api/scenes/${id}/layers`);
  console.log(`Running ${lens} on it, with ${model} …`);
  while (made.working) {
    await nap(POLL);
    made = await ask<Made>(`/api/scenes/${id}/layers`);
  }
  const failure = made.failed.find(one => one.lens === lens), layer = made.layers.find(one => one.lens === lens);
  if (failure || !layer) fail(`${lens} made nothing: ${failure?.why ?? 'nobody knows why.'}`);
  layerSaid(layer);
  process.exit(0);
}

async function lensesCommand(): Promise<void> {
  const at = await recorderHere();
  await starterSetHere(at);
  const lenses = await asked<FiledAbout[]>(at, '/api/lenses').catch(failed);
  for (const lens of lenses) {
    keptSaid(lens);
    if (lens.card) console.log(`${lens.id.padEnd(26)} ${lens.card.title}: ${lens.card.about}`);
  }
  await claimsSaid(at, lenses);
  process.exit(0);
}

async function listAis(): Promise<void> {
  const { ais } = await open(), [found, thinking] = await Promise.all([setups(ais), ais.available()]);
  for (const ai of found) {
    const mind = thinking.find(one => one.kind === ai.kind)!, keys = ai.keys as string[] | null;
    const models = mind.providers.flatMap(provider => provider.models.map(model => `${ai.kind}/${model.id}${model.usual ? ' (usual)' : ''}`));
    const how = !mind.ready ? mind.why : ai.local ? 'running' : ai.account ? `logged in: ${ai.account}` : keys?.length ? `keys for ${keys.join(', ')}` : 'ready';
    const next = !ai.there ? (ai.installs ? `jacklings ai install ${ai.kind}` : `get it at ${ai.site}`)
      : models.length ? ''
      : ai.logs ? `jacklings ai login ${ai.kind}`
      : keys ? `jacklings ai key ${ai.kind} <provider>` : '';
    console.log(`${String(ai.kind).padEnd(9)} ${String(ai.title).padEnd(22)} ${ai.version ? `${ai.version}  ` : ''}${how}${next ? `   → ${next}` : ''}`);
    if (models.length) console.log(`          ${models.join(', ')}`);
  }
}

async function aiOf(name: string | undefined) {
  const { ais } = await open(), mind = ais.kinds[name ?? ''];
  if (!mind) fail(`Which AI? One of: ${Object.keys(ais.kinds).join(', ')}`);
  return { ais, mind };
}

async function installedAI(name: string | undefined) {
  const { ais, mind } = await aiOf(name);
  if (!(await mind.setup().catch(() => ({ there: false }))).there)
    fail(`${mind.title} is not ${mind.local ? 'running' : 'installed'}. ${installs(mind) ? `First:  jacklings ai install ${name}` : `Get it at ${mind.site}`}`);
  return { ais, mind };
}

/** The project a command is started in. */
const projectHere = (command: string): string =>
  projectAt(process.cwd()) ?? fail(`${process.cwd()} is in no project: jacklings ${command} works in a folder with a package.json.`);

/** Installs the project, with a JackPack added to it or taken out: what the app does too. */
async function installHere(project: string, change?: JackPackChange): Promise<void> {
  console.log(`Installing ${project} …`);
  const before = change ? null : namedOf(project);
  await installProject(project, {}, change).catch(failed);
  const now = before ? namedOf(project).filter(name => !before.includes(name)) : [];
  if (now.length) console.log(`Its package.json names its JackPacks now, which come from the platform: ${now.join(', ')}.`);
  console.log('It is installed.');
}

async function installCommand([file]: string[]): Promise<void> {
  if (!file) return installHere(projectHere('install'));
  const kind = kindOfFile(file);
  if (!kind) fail(`Which file?  jacklings install <file> (${FILES})`);
  const recorder = await open(), held = new Blob([new Uint8Array(readFileSync(file))]);
  await riskSaid(kind, [(await fromFile(held).catch(failed)).manifest.id]);
  const one = await recorder.library.install(held, kind).catch((error: Error) => fail(error.message));
  console.log(`Installed: the ${WORDS[kind].one} ${one.id} ${versionSaid(one.built!.manifest.version)}. See:  jacklings ${WORDS[kind].path}`);
}

async function installAI([name]: string[]): Promise<void> {
  const { ais, mind } = await aiOf(name);
  if (!installs(mind)) fail(`The recorder cannot install ${mind.title}. Get it at ${mind.site}`);
  console.log(`Installing ${mind.title} …`);
  await ais.install(name!).catch(failed);
  console.log(`Done. Now:  jacklings ai ${mind.login ? `login ${name}` : `key ${name} <provider>`}`);
}

async function loginAI([name]: string[]): Promise<void> {
  const { mind } = await installedAI(name);
  if (!mind.login) fail(mind.keys ? `${mind.title} takes API keys:  jacklings ai key ${name} <provider>` : `${mind.title} needs no login.`);
  const { url, done } = await mind.login();
  console.log(url ? `Log in here:  ${url}` : 'Log in, in the browser that opened.');
  console.log(await done ? 'Logged in. See:  jacklings ais' : 'The login did not work.');
  process.exit(0);
}

async function logoutAI([name]: string[]): Promise<void> {
  const { mind } = await installedAI(name);
  if (!mind.logout) fail(`${mind.title} has no login.`);
  await mind.logout();
  console.log('Logged out.');
}

function secret(question: string): Promise<string> {
  const input = createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
  if (process.stdin.isTTY) (input as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = text => {
    if (text.startsWith(question)) process.stdout.write(question);
  };
  return new Promise(resolve => input.question(question, answer => {
    input.close();
    if (process.stdin.isTTY) process.stdout.write('\n');
    resolve(answer.trim());
  }));
}

async function keyAI([name, provider]: string[], options: Options): Promise<void> {
  const { ais, mind } = await installedAI(name);
  if (!mind.keys) fail(`${mind.title} takes no API keys${mind.login ? `: jacklings ai login ${name}` : '.'}`);
  const providers = await mind.keys.providers();
  if (!provider || !providers.includes(provider)) fail(`Which provider? One of: ${providers.join(', ')}`);
  if (options.forget) {
    await mind.keys.forget(provider);
    return console.log(`The key for ${provider} is forgotten.`);
  }
  const key = await secret(`The API key for ${provider} (not shown): `);
  if (!key) fail('No key.');
  console.log('Trying it …');
  const failed = await keepKey(ais, name!, provider, key);
  console.log(failed ?? 'It works. See:  jacklings ais');
  process.exit(failed ? 1 : 0);
}

async function scenesCommand(): Promise<void> {
  const { scenes } = await open(), all = scenes.all(), found = all.filter(one => 'began' in one);
  for (const one of all) if ('error' in one) console.log(one.error);
  if (!found.length) return console.log(`No scenes yet in ${home.scenes}`);
  for (const scene of found.sort((a, b) => b.began - a.began)) {
    const when = new Date(scene.began).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
    console.log(`${scene.id}  ${when.padEnd(22)}  ${scene.stage.title.padEnd(14)}  ${scene.state.padEnd(9)}  ${named(scene, scene.layers, filmLayer(scene.layers))}`);
  }
}

async function exportCommand([id, path]: string[]): Promise<void> {
  const { scenes } = await open();
  if (!scenes.known(id)) fail(scenes.refused(id) ?? `There is no scene "${id ?? ''}" in ${home.scenes}. See: jacklings scenes`);
  const { name, file } = await scenes.packed(id);
  writeWhole(path || name, file);
  console.log(`The scene is in ${path || name}`);
}

async function stagesCommand(): Promise<void> {
  const at = await recorderHere();
  await starterSetHere(at);
  const stages = await asked<(FiledAbout & Partial<StageListed>)[]>(at, '/api/stages').catch(failed);
  for (const stage of stages) {
    keptSaid(stage);
    if (!stage.card || !stage.settings) continue;
    console.log(`${''.padEnd(22)} ${stage.card.title}: ${stage.card.about.split('\n')[0]}`);
    console.log(`    --minutes ${stage.minutes!.usual}`.padEnd(40) + `  How long the scene runs at most, at least ${stage.minutes!.least}`);
    const usually = usual(stage.settings);
    for (const [name, setting] of Object.entries(stage.settings))
      console.log(`    --set ${name}=${JSON.stringify(usually[name])}`.padEnd(40) + `  ${setting.title}${setting.type === 'choice' || setting.type === 'choices' ? ` (${setting.options.join(', ')})` : ''}`);
    for (const [name, role] of Object.entries(stage.roles!)) console.log(`    role ${name}`.padEnd(40) + `  ${role.title}: ${role.least === role.most ? role.least : `${role.least} to ${role.most}`}`);
  }
  await claimsSaid(at, stages);
  process.exit(0);
}

/** The refused claims on the ids of these. */
async function claimsSaid(at: Running, listed: { id: string }[]): Promise<void> {
  const ids = new Set(listed.map(one => one.id));
  for (const claim of (await asked<Claim[]>(at, '/api/refused').catch(failed)).filter(one => ids.has(one.id))) console.log(`Not used: ${claim.error}`);
}

function keptSaid(about: FiledAbout): void {
  const packs = about.packs ?? [];
  const holds = packs.length ? `; with ${packs.map(packSaid).join(', ')}` : '';
  console.log(`${about.id.padEnd(22)} ${about.origin}${about.folder ? `, from ${about.folder}` : ''}`);
  if (about.build) console.log(`${''.padEnd(22)} ${versionSaid(about.version!)}, built with SDK ${about.sdk}${about.newerSdk ? ' (a newer one is here)' : ''}${holds}`);
  if (about.error) console.log(`${''.padEnd(22)} ${about.build ? 'Its newest save does not build' : 'It does not build'}: ${String(about.error).replaceAll('\n', `\n${''.padEnd(23)}`)}`);
}

/** An installed stage or lens taken off this computer, or a JackPack out of the project one is in, by its name. */
async function removeCommand([id]: string[]): Promise<void> {
  if (isAuthorsPack(id)) {
    const project = projectHere('remove'), users = await usersOf(project, id).catch(failed);
    await installHere(project, { remove: id });
    return console.log(`${id} is no longer in this project.${users.length ? ` ${users.map(one => one.id).join(', ')} ${users.length > 1 ? 'use it: they do not build without it' : 'uses it: it does not build without it'}. To have it again:  npx jacklings add ${id}` : ''}`);
  }
  const { library } = await open();
  try { library.remove(idOf(id ?? '', library.ids())); } catch (error) { fail((error as Error).message); }
  console.log('It is gone from here.');
}

async function packCommand([given]: string[], options: Options): Promise<void> {
  if (!given) fail('Which folder?  jacklings pack <folder> [--author A [--version N]] [--out file]');
  const [author] = options.author ?? [], [version] = options.version ?? [], [out] = options.out ?? [];
  console.log(await pack(resolve(given), { ...author && { author }, ...version !== undefined && { version: Number(version) }, ...out && { out } }));
}

async function describeCommand([folder]: string[]): Promise<void> {
  await sandboxReady();
  console.log(jackpackSaid(await described(resolve(folder ?? '.'))));
}

/** Says whose risk these are, before they are installed, where somebody else made them. It asks nothing: an AI works here too. */
async function riskSaid(shelf: Shelf, ids: string[]): Promise<void> {
  const at = platformHere(), own = at.token ? (await me(at).catch(() => null))?.author : null;
  for (const id of ofOthers(ids, own)) console.log(ownRisk(shelf, id));
}

/** Adds a JackPack to the project, from a file or by its name from the platform, and installs the project; says before whose what comes
 * is, and after what it brings. */
async function addCommand([what]: string[]): Promise<void> {
  if (!what) fail(`Which JackPack?  jacklings add ${ADDABLE}`);
  const project = projectHere('add'), file = what.endsWith(JACKPACK_EXTENSION) ? new Blob([new Uint8Array(readFileSync(resolve(what)))]) : null;
  let added = what;
  await installHere(project, { add: file ?? what, coming: names => { added = names[0]!; return riskSaid('jackpack', names); } });
  const { jackpack } = (await usesOf(project, new Set())).find(one => one.name === added)!;
  console.log(jackpackSaid(jackpack!));
}

function platformHere(): Platform {
  try { return platformOf(home.platformToken); } catch (error) { return fail((error as Error).message); }
}

function failed(error: Error): never {
  return fail(error.message);
}

function openInBrowser(page: string): void {
  if (!/^https?:$/.test(new URL(page).protocol)) return;
  const [opener, ...args] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler'] : ['xdg-open'];
  spawn(opener!, [...args, page], { stdio: 'ignore', detached: true, env: envForOthers() }).on('error', () => {}).unref();
}

/** A refusal of the token kept in the home: one no longer good (401) is deleted, and said so. */
function keptRefusal(at: Platform, error: Error): Error {
  if (!(error instanceof Refused) || error.status !== 401) return error;
  forget(home.platformToken);
  return new Refused(401, `The login kept for ${hostOf(at)} is no longer good: it is deleted.`);
}

/** Logs this computer in to the platform: the person types its code on a page of the platform and lets it in there. */
async function login(at: Platform, opening: boolean): Promise<{ at: Platform; who: Me }> {
  const ours = await loggedIn(home.platformToken, at.address, (page, code) => {
    console.log(`Open ${page}\nType this code there: ${code}`);
    if (opening) openInBrowser(page);
  }).catch(failed);
  const who = await me(ours).catch(failed);
  console.log(`Logged in as ${who.name}.`);
  return { at: ours, who };
}

async function loginCommand(_: string[], options: Options): Promise<void> {
  await login(platformHere(), !options['no-open']);
}

/** Who is logged in with the token kept, if one is kept and still good: one no longer good is said, and deleted. */
async function whoIs(at: Platform): Promise<Me | null> {
  if (!at.token) return null;
  return me(at).catch((error: Error) => {
    const why = keptRefusal(at, error);
    return why instanceof Refused && why.status === 401 ? (console.log(why.message), null) : fail(why.message);
  });
}

async function whoamiCommand(): Promise<void> {
  const at = platformHere(), who = await whoIs(at);
  console.log(who ? `${who.name}${who.author ? ` (${who.author})` : ''}, on ${hostOf(at)}` : `Nobody is logged in to ${hostOf(at)}.`);
}

async function logoutCommand(): Promise<void> {
  const at = platformHere();
  if (!at.token) return console.log(`Nobody is logged in to ${hostOf(at)}.`);
  const why = await loggedOut(home.platformToken, at);
  console.log(why ? `${why} The login is deleted here, but not ended there.` : 'Logged out.');
}

function yes(question: string): Promise<boolean> {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(said => input.question(question, answer => {
    input.close();
    said(!/^n/i.test(answer.trim()));
  }));
}

/** The one logged in, else, on a terminal, the one who logs in now, once they agreed to the terms and chose a name. */
async function person(): Promise<Publisher> {
  let at = platformHere(), who = await whoIs(at);
  if (!who) {
    if (!process.stdin.isTTY || !await yes(`Not logged in to ${hostOf(at)}. Log in now? [Y/n] `)) fail('First:  jacklings login');
    ({ at, who } = await login(at, true));
  }
  if (!who.agreed || !who.author) return fail(`${who.agreed ? 'Choose the name your stages are called by' : 'Agree to the terms'} first:  ${at.address}${CONNECT}`);
  return { at, author: who.author, upload: (to, file) => uploaded(at, to, file).catch((error: Error) => { throw keptRefusal(at, error); }) };
}

async function publishCommand([given]: string[], options: Options): Promise<void> {
  if (!given) fail('Which folder?  jacklings publish <folder> [--dry-run] [--release author]');
  const [author] = options.release ?? [];
  await publish(resolve(given), { publisher: async () => (author === undefined ? person() : releaseOf(author)), dryRun: !!options['dry-run'], say: line => console.log(line) });
}

const COMMANDS: Record<string, Command> = {
  ais: { about: 'the AIs: installed? logged in? which models?', run: listAis },
  'ai install': { args: '<ai>', about: 'installs an AI', run: installAI },
  'ai login': { args: '<ai>', about: 'logs in to an AI with your account', run: loginAI },
  'ai logout': { args: '<ai>', about: 'logs out of an AI', run: logoutAI },
  'ai key': { args: '<ai> <provider>', options: { forget: '' }, about: 'keeps an API key for a provider, or forgets it', run: keyAI },
  stages: { about: 'the stages, where each comes from, and what can be set on them', run: stagesCommand },
  record: {
    args: '<stage|setup.json>', options: { set: 'key=value …', minutes: '<n>', model: '<ai>/<model>', after: 'review,<lens> …', 'no-wait': '' }, run: recordCommand,
    about: "records a scene as the setup file says (or as usual), on the\nrecorder that runs or on one of its own, until what follows it is done;\n--after: the review and lenses that follow it, on the usual AI (none unless asked)",
  },
  scenes: { about: 'the scenes on this computer, newest first', run: scenesCommand },
  lenses: { about: 'the lenses, and where each comes from', run: lensesCommand },
  lens: { args: '<lens> <id> [what it should focus on]', options: { model: '<ai>/<model>' }, about: 'runs a lens on a scene (again), with that AI, focused as you say', run: lensCommand },
  export: { args: '<id> [file]', about: 'a scene as a .jacky file', run: exportCommand },
  pack: {
    args: '<folder>', options: { author: 'A', version: 'N', out: 'file' }, run: packCommand,
    about: `a stage or a lens as a file, as built here (local/…), or with --author as that\nauthor publishes it; a JackPack as a ${JACKPACK_EXTENSION}`,
  },
  describe: { args: '[folder]', about: "lists a JackPack's traits in its package.json, as they are built, as pack and publish do", run: describeCommand },
  add: { args: ADDABLE, about: 'adds a JackPack to the project you are in, by its name from the\nplatform or from a file, and installs it', run: addCommand },
  login: { options: { 'no-open': '' }, about: 'logs in to the platform, in the browser', run: loginCommand },
  logout: { about: 'logs out of the platform', run: logoutCommand },
  whoami: { about: 'says who is logged in to the platform', run: whoamiCommand },
  publish: {
    args: '<folder>', options: { 'dry-run': '', release: 'author' }, run: publishCommand,
    about: "runs the project's tests, then uploads a stage or a lens, as yours, or a\nJackPack, to the platform, public at once; --release: what comes\nwith Jacklings, as the release's author, where a release token can be asked for",
  },
  install: { args: '[file]', about: `installs the project you are in: its JackPacks from the platform, the rest\nfrom npm; or, from a file, a stage or a lens (${FILES})`, run: installCommand },
  remove: { args: '<id|@author/name>', about: 'deletes an installed stage or lens; or, by its name, takes a JackPack out\nof the project you are in', run: removeCommand },
  serve: { options: { port: 'N', after: 'review,<lens> …', 'with-parent': '' }, about: 'the local API, without the app: for tests and headless use;\n--after: what follows every scene whose start names nothing to follow it;\nwith --with-parent it ends when its stdin closes, as the app that started it ends', run: serveCommand },
  studio: {
    args: '[folder]', run: studioCommand,
    about: 'the stages and lenses of a project (here, unless named) in the Studio of the\nJacklings app, lent to its recorder, built on every save, while this runs',
  },
};

/** Commands by a name they had before: it still works, and the help does not say it. */
const OLD_NAMES: Record<string, string> = { garage: 'studio' };

/** How a command is called: its name, what it takes, and its options. */
const usageOf = (name: string, { args, options = {} }: Command): string =>
  [`jacklings ${name}`, args, ...Object.entries(options).map(([option, value]) => `[--${option}${value && ` ${value}`}]`)].filter(Boolean).join(' ');

const COLUMN = 39;

const HELP = `${Object.entries(COMMANDS).map(([name, command]) => {
  const usage = usageOf(name, command), [first, ...more] = command.about.split('\n'), pad = ''.padEnd(COLUMN);
  return [usage.length < COLUMN ? `${usage.padEnd(COLUMN)}${first}` : `${usage}\n${pad}${first}`, ...more.map(line => `${pad}${line}`)].join('\n');
}).join('\n')}

stages, lenses, record and lens ask the recorder that serves this computer, else one of their own while
they run, and lend it the project they run in (record: the setup file's) while they run. A stage or a lens is
called by its id (author/name), or by its name alone where only one has that name.

Everything is kept in ${home.folder}`;

/** What a command is given: its args, and the options it takes. Another option, or one without the value it
 * needs, is refused. */
function given(name: string, { options: taken = {} }: Command, words: string[]): { args: string[]; options: Options } {
  const args: string[] = [], options: Options = {};
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    if (!word.startsWith('--')) {
      args.push(word);
      continue;
    }
    const option = word.slice(2), names = Object.keys(taken).map(one => `--${one}`);
    if (!Object.hasOwn(taken, option)) fail(`jacklings ${name} takes no ${word}${names.length ? `: it takes ${names.join(', ')}` : ''}.`);
    const value = taken[option] ? words[++i] : '';
    if (value === undefined || value.startsWith('--')) fail(`${word} of jacklings ${name} needs a value:  ${word} ${taken[option]}`);
    (options[option] ??= []).push(value);
  }
  return { args, options };
}

const [word = '', ...rest] = process.argv.slice(2), first = Object.hasOwn(OLD_NAMES, word) ? OLD_NAMES[word]! : word, two = `${first} ${rest[0] ?? ''}`;
const name = Object.hasOwn(COMMANDS, two) ? two : Object.hasOwn(COMMANDS, first) ? first : fail(HELP);
const { args, options } = given(name, COMMANDS[name]!, name === two ? rest.slice(1) : rest);
await COMMANDS[name]!.run(args, options).catch(failed);
