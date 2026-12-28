// A folder of TypeScript is built into rules, loaded into the sandbox, and runs there as it does directly.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { before, test } from 'node:test';
import { API, BUILT_IN_PACK, SDK_PACKAGES, buildOf, toFile, fromFile, type StageDefinition } from '@jacklings/host';
import { checked } from '@jacklings/record';
import { wait } from '@jacklings/stage';
import { built, sdk, traitsOf } from '@jacklings/pack';
import { heldTime, loaded, sandboxReady, Scene, type Limits } from '../src/index.ts';
import pond, { frogs } from './pond/stage.ts';

before(sandboxReady);

function folderOf(files: Record<string, string | Buffer>): string {
  const folder = mkdtempSync(join(tmpdir(), 'built-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  return folder;
}
const pondFolder = () => {
  const folder = folderOf({ 'cover.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xd9]), 'README.md': 'A pond.' });
  cpSync(join(import.meta.dirname, 'pond', 'stage.ts'), join(folder, 'stage.ts'));
  return folder;
};

const stageWith = (tools: Record<string, string>, before = '', traits = '') => `import type { ExportedStage } from '@jacklings/host';
${before}
const stage: ExportedStage = {
  title: 'Probe', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {}, looks: () => ({ shapes: {}, things: {}, lines: {} }),
  traits: [${traits}],
  roles: { frog: { title: 'Frog', least: 1, most: 1 } },
  verbs: () => ({}),
  phases: () => [{ kind: 'play', most: 60 }],
  create: (_chosen, host) => ({
    scenery: () => ({ blocks: [], things: [] }),
    briefing: () => ({ knows: '', brief: 'You are a frog.' }),
    opening: () => '',
    begins() { for (const { id } of host.jacklings) host.write({ type: 'enter', thing: { what: 'jackling', id, status: 'alive' } }); },
    tools: () => ({ ${Object.keys(tools).map(name => `${name}: { about: '', args: {} }`).join(', ')} }),
    act(who, tool, args) {
      const told = ((): string => {
        switch (tool) {
${Object.entries(tools).map(([name, body]) => `          case '${name}': { ${body} }`).join('\n')}
          default: return '';
        }
      })();
      return { told };
    },
    outcome: () => '',
  }),
};
export default stage;
`;
const troubles = (scene: Scene): string[] => {
  const heard: string[] = [];
  scene.listeners.push({ broke: error => heard.push(error) });
  return heard;
};
const sceneOn = async (source: string, limits?: Limits) => {
  const time = heldTime(), scene = new Scene(loaded(await built({ folder: folderOf({ 'stage.ts': source }), id: 'mia/probe', limits }), limits).stage!, { time, seed: 1, params: frogs(1) });
  scene.start();
  time.pass(0);
  return scene;
};

test('a folder is built into a stage: its manifest read from its own code, its looks, the things of its stage as it starts, and its cover', async () => {
  const stage = await built({ folder: pondFolder(), id: 'mia/pond', version: 3 });
  assert.deepEqual([stage.manifest.id, stage.manifest.version, stage.manifest.api, stage.manifest.packs, stage.manifest.traits], ['mia/pond', 3, API, [], []]);
  assert.deepEqual([stage.card.title, stage.manifest.stage!.roles.frog!.most, Object.keys(stage.manifest.stage!.verbs).length], ['Pond', 8, Object.keys(pond.verbs({})).length]);
  assert.deepEqual(stage.looks, pond.looks({}));
  assert.deepEqual(stage.preview, { blocks: [], things: [{ what: 'block', kind: 'lily', at: [2, 0, 0] }] });
  assert.equal(stage.card.cover, 'data:image/jpeg;base64,/9j/2Q==');
  assert.deepEqual(await fromFile(await toFile(stage)), JSON.parse(JSON.stringify(stage)), 'it is a stage as host files it');
});

test('the same folder gives the same build wherever it is, and its rules say nothing of this computer or of Node', async () => {
  const [one, other] = await Promise.all([built({ folder: pondFolder(), id: 'mia/pond' }), built({ folder: pondFolder(), id: 'mia/pond' })]);
  assert.equal(buildOf(one), buildOf(other));
  const map = Buffer.from(one.rules.slice(one.rules.lastIndexOf(',') + 1), 'base64').toString();
  assert.deepEqual((JSON.parse(map) as { sources: string[] }).sources.sort(), ['@jacklings/host/src/guest.ts', '@jacklings/host/src/trait.ts', '@jacklings/host/src/wire.ts', '@jacklings/looks/src/looks.ts',
    '@jacklings/record/src/record.ts', '@jacklings/stage/src/builtin.ts', '@jacklings/stage/src/time.ts', '@jacklings/stage/src/trait.ts', 'entry', 'stage.ts'], 'of the SDK, what it uses and the SDK\'s own traits');
  for (const told of [one.rules, map]) assert.ok(!told.includes(tmpdir()) && !told.includes(import.meta.dirname) && !/require\(|node:|process\./.test(told));
});

async function pondScene(definition: StageDefinition) {
  const time = heldTime(), scene = new Scene(definition, { time, seed: 7, params: frogs(2, { minutes: 2 }), began: Date.UTC(2026, 10, 28, 9), id: 'k7pm2xq9fte' });
  const broke = troubles(scene), answers: string[] = [];
  scene.start();
  const at = async (seconds: number, who: number, tool: string, args: Record<string, unknown> = {}) => {
    await time.catchUp(seconds);
    answers.push(await scene.act(who, tool, args));
  };
  await at(1, 1, 'look');
  await at(2, 1, 'ring', { seconds: 5 });
  await time.catchUp(3);
  const waited = scene.act(2, 'wait', { seconds: 30 });
  await time.catchUp(8);
  answers.push(await waited);
  await at(9, 1, 'ring', { seconds: 5 });
  await at(10, 2, 'hush');
  await at(11, 2, 'peek');
  const knocked = at(12, 1, 'knock');
  await at(13, 2, 'roll');
  await at(14, 2, 'open');
  await knocked;
  await at(20, 1, 'look');
  await at(21, 1, 'roll');
  await at(22, 2, 'slip');
  await at(24, 1, 'drown');
  scene.stopped(1);
  await at(40, 3, 'croak', { text: 'anyone?' });
  await time.catchUp(200);
  return { scene, broke, answers: answers.flatMap(answer => answer.split('\n')) };
}

test('a scene on a stage in the sandbox writes the identical record to one on the same stage run directly: timers, causes, what jacklings are told, tools that answer later, the seeded random', async () => {
  const held = loaded(await built({ folder: pondFolder(), id: 'mia/pond' }));
  const direct = await pondScene(pond), sandboxed = await pondScene(held.stage!);
  assert.deepEqual(sandboxed.scene.lines, direct.scene.lines);
  assert.deepEqual(sandboxed.scene.jacklings, direct.scene.jacklings);
  assert.deepEqual(sandboxed.answers, direct.answers);
  assert.deepEqual([direct.scene.ended?.why, checked([...direct.scene.lines]).length], ['Nobody won.', direct.scene.lines.length]);
  for (const told of ['You wait.', 'The bell rings.', 'You stop the bell.', 'Frog 2 opens.', 'It is second 14 of 120.', 'That did not work.'])
    assert.ok(direct.answers.includes(told), told);
  const { lines } = direct.scene, rang = lines.findIndex(line => line.type === 'effect');
  assert.deepEqual([lines.filter(line => line.type === 'effect').length, lines[lines[rang]!.type === 'effect' ? lines[rang]!.of! : 0]!.type], [1, 'act'], 'the bell that was hushed never rang, and the one that rang is of the act that set it');
  assert.deepEqual(lines.filter(line => line.type === 'told' && line.of === rang).length, 2, 'the number a stage is given for a line it wrote is the line\'s, through the sandbox too');
  assert.match(sandboxed.broke.join(), /The bank is slippery\.\n.*stage\.ts:\d+:\d+/s);
  held.close();
});

test('one loaded stage runs many scenes, each apart from the others', async () => {
  const { stage } = loaded(await built({ folder: pondFolder(), id: 'mia/pond' }));
  const scenes = [1, 2].map(seed => { const time = heldTime(), scene = new Scene(stage!, { time, seed, params: frogs(1) }); scene.start(); time.pass(0); return scene; });
  await scenes[0]!.act(1, 'hop', { by: 3 });
  assert.equal(await scenes[0]!.act(1, 'look', {}), scenes[0]!.stage.senses!(1));
  assert.match(await scenes[1]!.act(1, 'look', {}), /, at 1\. /);
});

test('in the sandbox there is nothing of Node, no timer, and no clock or chance but the stage\'s', async () => {
  const scene = await sceneOn(stageWith({
    probe: 'return [typeof globalThis.require, typeof process, typeof fetch, typeof setTimeout, typeof setInterval, typeof queueMicrotask, typeof globalThis.module].join();',
    now: 'return String(Date.now());',
    today: 'return String(new Date());',
    dice: 'return String(Math.random());',
    given: 'console.log("quiet"); return new Date(host.began + host.now() * 1000).toISOString() + " " + (host.random() < 1);',
  }));
  const broke = troubles(scene);
  assert.equal(await scene.act(1, 'probe', {}), 'undefined,undefined,undefined,undefined,undefined,undefined,undefined');
  for (const tool of ['now', 'today', 'dice']) assert.equal(await scene.act(1, tool, {}), 'That did not work.');
  assert.match(broke.join(), /no clock of their own.*no clock of their own.*no chance of their own/s);
  assert.match(await scene.act(1, 'given', {}), /^\d{4}-.*Z true$/);
});

test('what is wrong with a folder is said with the author\'s file and line', async () => {
  const stage = stageWith({});
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': 'const a = 1;\nconst b = ;\nexport default a;' }), id: 'mia/x' }), /^Error: stage\.ts:2:\d+: Unexpected ";"/);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': `import { readFileSync } from 'node:fs';\nexport const read = readFileSync;\n${stage}` }), id: 'mia/x' }), /^Error: stage\.ts:1:\d+: "node:fs" is not there for a stage or a lens: nothing of Node is\./);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': `${stage}import './more.ts';` }), id: 'mia/x' }), /stage\.ts:\d+:\d+: There is no file "\.\/more\.ts"\./);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': `import '../outside.ts';` }), id: 'mia/x' }), /stage\.ts:1:\d+: (There is no file|"\.\.\/outside\.ts" lies outside its package)/);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': `import '@tom/farming';` }), id: 'mia/x' }), /stage\.ts:1:\d+: There is no "@tom\/farming": install it \(npx jacklings install\), or give its path in tsconfig\.json\./);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': 'const stage = undefined as unknown as { title: string };\nexport const title = stage.title;' }), id: 'mia/x' }), /^Error: stage\.ts:2: .*title/);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': 'export const nothing = 1;' }), id: 'mia/x' }), /Its stage\.ts exports no stage by default\./);
  await assert.rejects(built({ folder: folderOf({ 'world.ts': stage }), id: 'mia/x' }), /This folder has no entry: a stage's is stage\.ts .*a lens's lens\.ts/);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': stage, 'lens.ts': stage }), id: 'mia/x' }), /more than one entry \(stage\.ts, lens\.ts\)/);
  await assert.rejects(built({ folder: folderOf({ 'stage.ts': stage }), id: 'Mia' }), /An id is author\/name, in small letters, digits and hyphens: "Mia" is not\./);
  await assert.rejects(built({ folder: folderOf({ 'lens.ts': 'export const lenses = { other: { title: \'Other\', about: \'\', make: () => ({}) } };' }), id: 'mia/x' }), /Its lens\.ts exports no lens by default\./);
});

test('what is built records the version of the SDK it is built against, which all packages of Jacklings share', async () => {
  const root = join(import.meta.dirname, '..', '..'), versionIn = (folder: string) => (JSON.parse(readFileSync(join(root, folder, 'package.json'), 'utf8')) as { version: string }).version;
  const { workspaces } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { workspaces: string[] };
  assert.deepEqual(SDK_PACKAGES, ['@jacklings/stage', '@jacklings/lens', '@jacklings/looks']);
  assert.deepEqual([...new Set(workspaces.map(versionIn))], [sdk()], 'one version: a fix in any package shows as a newer SDK');
  const lens = await built({ folder: folderOf({ 'lens.ts': 'import { lens } from \'@jacklings/lens\';\nexport default lens({ title: \'Nothing\', about: \'Makes no marks.\', makes: [\'marks\'], make: () => ({}) });' }), id: 'mia/nothing' });
  assert.deepEqual([lens.manifest.sdk, (await built({ folder: pondFolder(), id: 'mia/pond' })).manifest.sdk], [versionIn('lens'), sdk()]);
});

test('what a jackling is told or a stage writes crosses the border as it is, even where it names a place in the rules; only what broke is told by the author\'s file', async () => {
  const text = 'See rules.js:1:1, said "Ana".';
  const time = heldTime(), scene = new Scene(loaded(await built({ id: 'mia/probe', folder: folderOf({
    'odd "name".ts': 'export const fall = (): never => { throw new Error(\'It fell at rules.js:1:1.\'); };',
    'stage.ts': stageWith({ echo: 'host.write({ type: \'effect\', what: \'echoed\', text: TEXT }); host.tell(who, TEXT); return TEXT;', fall: 'return fall();' }, `import { fall } from './odd "name".ts';\nconst TEXT = ${JSON.stringify(text)};`),
  }) })).stage!, { time, seed: 1, params: frogs(1) });
  const broke = troubles(scene);
  scene.start();
  time.pass(0);
  assert.equal(await scene.act(1, 'echo', {}), `${text}\n${text}`);
  assert.deepEqual(scene.lines.slice(-3).map(line => 'text' in line && line.text), [text, text, text]);
  assert.equal(await scene.act(1, 'fall', {}), 'That did not work.');
  assert.match(broke.join(), /It fell at .*\.\n\s+at fall \(odd "name"\.ts:1:\d+\)/);
});

/** A maker as the SDK makes one, in JavaScript: it needs no options, and is always the same trait. */
const MAKER = 'const maker = (kind, name, brings = []) => { let made; const make = () => (made ??= { kind, name, about: name, maker: make, brings }); return Object.defineProperties(make, { name: { value: name }, kind: { value: kind }, about: { value: name } }); };';

test('a stage built with traits from a JackPack carries them inside, and its manifest says its JackPacks by their npm names, and each trait it has with its package; the folders it is built from are told', async () => {
  const project = folderOf({
    'node_modules/@tom/farming/package.json': JSON.stringify({ name: '@tom/farming', version: '2.0.0', type: 'module', exports: { '.': './index.js', './tools': './tools.js' } }),
    'node_modules/@tom/farming/index.js': `import { seeds } from './seeds.js';\n${MAKER}\nconst grain = maker('thing', 'grain');\nexport const field = Object.assign(maker('thing', 'field', [grain]), { seeds });`,
    'node_modules/@tom/farming/seeds.js': 'export const seeds = 3;',
    'node_modules/@tom/farming/tools.js': `${MAKER}\nexport const hoe = maker('thing', 'hoe');`,
    'node_modules/@ann/sums/package.json': JSON.stringify({ name: '@ann/sums', version: '1.0.0', type: 'module', exports: { '.': './index.js' } }),
    'node_modules/@ann/sums/index.js': 'export const twice = n => 2 * n;',
    'hill/stage.ts': stageWith({ sow: 'return `You have ${twice(field.seeds)} seeds.`;' },
      `import { field } from '@tom/farming';\nimport { hoe } from '@tom/farming/tools';\nimport { twice } from '@ann/sums';\n${MAKER}\nconst sow = maker('verb', 'sow');`, 'field(), field().brings[0]!(), hoe(), sow()'),
  });
  const from = new Set<string>(), hill = await built({ folder: join(project, 'hill'), id: 'mia/hill', from });
  const time = heldTime(), scene = new Scene(loaded(hill).stage!, { time, params: frogs(1) });
  scene.start();
  time.pass(0);
  assert.equal(await scene.act(1, 'sow', {}), 'You have 6 seeds.');
  assert.match(hill.rules, /@tom\/farming\/seeds\.js/);
  assert.deepEqual(hill.manifest.packs, [{ name: '@ann/sums', version: 1 }, { name: '@tom/farming', version: 2 }], 'a JackPack it imports only helpers of is one too');
  assert.deepEqual(hill.manifest.traits, [{ kind: 'verb', name: 'sow', about: 'sow' }, { kind: 'thing', name: 'field', about: 'field', pack: '@tom/farming' },
    { kind: 'thing', name: 'grain', about: 'grain', pack: '@tom/farming' }, { kind: 'thing', name: 'hoe', about: 'hoe', pack: '@tom/farming' }]);
  assert.deepEqual([...from].sort(), ['@ann/sums', '@tom/farming'].map(name => realpathSync(join(project, 'node_modules', ...name.split('/')))));
});

test('a stage built with the verbs of the SDK says them of its package, which is no JackPack', async () => {
  const stage = await built({ id: 'mia/still', folder: folderOf({ 'stage.ts': `import { defineStage, wait } from '@jacklings/stage';
export default defineStage({ title: 'Still', about: 'A test.', teaser: 'Who wins?', rules: [], ends: '', minutes: { usual: 10, least: 1 }, settings: {}, phases: () => [{ kind: 'play', most: 60, verbs: [wait()] }] });` }) });
  assert.deepEqual([stage.manifest.packs, stage.manifest.traits], [[], [{ kind: 'verb', name: 'wait', about: wait.about, pack: BUILT_IN_PACK }]]);
  assert.equal(BUILT_IN_PACK, '@jacklings/stage');
});

test('code that takes more memory than it may is stopped, and its scene ends saying so', async () => {
  const scene = await sceneOn(stageWith({ hoard: 'const all = []; for (;;) all.push(new Array(10000).fill(all.length));' }), { megabytes: 16, seconds: 10 });
  assert.equal(await scene.act(1, 'hoard', {}), 'That did not work.');
  assert.deepEqual(scene.ended, { why: 'The stage broke: Its code used more than 16 MB: it was stopped.', by: 'broke' });
});

test('code that never comes back is stopped, its scene ends saying so, and other stages go on', async () => {
  const other = await sceneOn(stageWith({ ping: 'return "pong";' }));
  const scene = await sceneOn(stageWith({ spin: 'for (;;) {}', deep: 'const down = (): number => down() + 1; return String(down());' }), { megabytes: 64, seconds: 0.2 });
  assert.equal(await scene.act(1, 'deep', {}), 'That did not work.');
  assert.equal(scene.ended, null, 'code that calls itself without end breaks its tool only');
  assert.equal(await scene.act(1, 'spin', {}), 'That did not work.');
  assert.deepEqual(scene.ended, { why: 'The stage broke: Its code did not come back within 0.2 s: it was stopped.', by: 'broke' });
  assert.equal(await other.act(1, 'ping', {}), 'pong');
});

test('rules that start nothing are none, and a stage built for another host interface is refused with a sentence saying so', async () => {
  const manifest = { id: 'mia/x', version: 1, api: API } as never;
  assert.throws(() => loaded({ manifest, rules: 'var nothing = 1;' }), /These rules start nothing/);
  assert.throws(() => loaded({ manifest, rules: 'throw new Error("at once")' }), /at once/);
  const stage = await built({ folder: pondFolder(), id: 'mia/pond' });
  assert.throws(() => loaded({ ...stage, manifest: { ...stage.manifest, api: 1 } }), { message: `It was built for host interface 1, and this engine keeps to ${API}: build it again from its source.` });
  await assert.rejects(fromFile(await toFile({ ...stage, manifest: { ...stage.manifest, api: 1 } })), new RegExp(`A stage for host interface 1: this one is ${API}\\.`));
});

test('a JackPack, imported by its name, lists the traits it exports, as their makers say them: without making one', async () => {
  const folder = folderOf({
    'package.json': JSON.stringify({ name: '@tom/farming', type: 'module', exports: { '.': './index.js' } }),
    'index.js': `${MAKER}\nconst grain = maker('thing', 'grain');\nexport const field = maker('thing', 'field', [grain]);\nexport const plough = Object.defineProperties(() => { throw new Error('Made.'); }, { name: { value: 'plough' }, kind: { value: 'thing' }, about: { value: 'A plough.' } });\nexport const seeds = 3;`,
  });
  assert.deepEqual(await traitsOf(folder), [
    { kind: 'thing', name: 'field', about: 'field' },
    { kind: 'thing', name: 'plough', about: 'A plough.' },
  ]);
});

test('an error of the rules says what broke, of which kind, then where in its author\'s file', async () => {
  for (const [breaks, said] of [['Math.random();', /^Error: Rules have no chance of their own/], ['(null as any).bell;', /^TypeError: /]] as const) {
    const source = stageWith({}).replace('scenery: () => ({ blocks: [], things: [] }),', `scenery: () => { ${breaks} return { blocks: [], things: [] }; },`);
    await assert.rejects(built({ folder: folderOf({ 'stage.ts': source }), id: 'mia/probe' }),
                         (error: Error) => said.test((error.cause as Error).stack ?? '') && /\n\s*at [\s\S]*\(stage\.ts:\d+/.test((error.cause as Error).stack ?? ''));
  }
});
