// Publishes every package here to npm, in two steps: `node publish.ts stage` puts them where npm holds them back, which the release
// workflow may by its identity and a person by `npm login`; `node publish.ts approve` lets them out, which only a person may, by a
// second factor. Approving first builds them too, and stops unless npm holds the very same. Either takes `--registry <url>`, goes
// through them each after those it needs, and run again goes on where it stopped: a version already on npm is passed over.

import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { packAll, type About } from './packages.ts';

/** Packages in an order where each comes after those of them it needs. Throws where they need each other in a circle. */
export function inOrder<One extends { about: Pick<About, 'name' | 'dependencies' | 'peerDependencies'> }>(packages: One[]): One[] {
  const ordered: One[] = [];
  const left = new Map(packages.map(one => [one.about.name, one]));
  while (left.size) {
    const ready = [...left.values()].filter(({ about }) => !Object.keys({ ...about.dependencies, ...about.peerDependencies }).some(name => left.has(name)));
    if (!ready.length) throw new Error(`These packages need each other in a circle: ${[...left.keys()].join(', ')}.`);
    for (const one of ready) left.delete(one.about.name);
    ordered.push(...ready);
  }
  return ordered;
}

/** Whether a version of a package is on the registry. */
export async function isThere(registry: string, name: string, version: string): Promise<boolean> {
  const answer = await fetch(`${registry.replace(/\/$/, '')}/${name.replace('/', '%2f')}`, { headers: { 'Cache-Control': 'no-cache' } });
  if (!answer.ok) await answer.body?.cancel();
  if (answer.status === 404) return false;
  if (!answer.ok) throw new Error(`${registry} answered ${answer.status} for ${name}.`);
  return version in ((await answer.json()) as { versions: object }).versions;
}

export interface Packed { about: Pick<About, 'name' | 'version'>; file: string }

/** One of `npm stage list --json`. */
interface Staged { id: string; packageName: string; version: string; tag: string; createdAt: string; actor: string }

const called = ({ about: { name, version } }: Packed): string => `${name} ${version}`;

/** Runs npm in this terminal, where it may ask for a second factor; `read` takes what it prints instead. → whether it went well, and that. */
async function npm(args: string[], { read = false, cwd }: { read?: boolean; cwd?: string } = {}): Promise<{ ok: boolean; printed: string }> {
  const child = spawn('npm', args, { cwd, stdio: ['inherit', read ? 'pipe' : 'inherit', 'inherit'] });
  let printed = '';
  child.stdout?.setEncoding('utf8').on('data', (text: string) => { printed += text; });
  const [code] = await once(child, 'close');
  return { ok: code === 0, printed };
}

/** Whether npm refused to stage a version because it holds it already. The workflow's token may not list what is staged,
 *  so this answer is all there is to tell by; whether it holds the same is for `approve` to see. */
export function isHeld(printed: string, version: string): boolean {
  const { error } = JSON.parse(printed || '{}') as { error?: { code: string; summary: string } };
  return error?.code === 'E409' && error.summary.includes(`previously staged version "${version}"`);
}

export async function stage(packed: Packed[], registry: string): Promise<void> {
  for (const one of packed) {
    const { ok, printed } = await npm(['stage', 'publish', one.file, '--access', 'public', '--json', '--registry', registry], { read: true });
    if (!ok && !isHeld(printed, one.about.version)) throw new Error(`${called(one)} was not staged, nor what comes after it. Run this again to go on from here.`);
    console.log(`${called(one)} ${ok ? 'is staged' : 'was staged before'}.`);
  }
}

const unzipped = (file: string): Buffer => gunzipSync(readFileSync(file));

/** Whether npm holds what is built here, however each was compressed; names the files that differ. */
async function isSame({ file }: Packed, { id }: Staged, registry: string): Promise<boolean> {
  const at = mkdtempSync(join(tmpdir(), 'staged-'));
  try {
    const { ok } = await npm(['stage', 'download', id, '--json', '--registry', registry], { read: true, cwd: at });
    const [held] = readdirSync(at);
    if (!ok || !held) throw new Error(`What npm holds as ${id} could not be downloaded.`);
    if (unzipped(join(at, held)).equals(unzipped(file))) return true;
    await npm(['diff', `--diff=file:${join(at, held)}`, `--diff=file:${file}`, '--diff-name-only'], { cwd: at });
    return false;
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
}

export async function approve(packed: Packed[], registry: string): Promise<void> {
  if (!packed.length) return;
  const { ok, printed } = await npm(['stage', 'list', '--json', '--registry', registry], { read: true });
  if (!ok) throw new Error('npm did not list what is staged. Are you logged in (`npm login`)?');
  const staged = JSON.parse(printed) as Staged[];
  const ids: string[] = [], wrong: string[] = [];
  for (const one of packed) {
    const held = staged.find(({ packageName, version }) => packageName === one.about.name && version === one.about.version);
    if (!held) {
      wrong.push(`${called(one)} is not staged, or npm does not show yet that it is published.`);
      continue;
    }
    const same = await isSame(one, held, registry);
    console.log(`${called(one)}, as ${held.tag}, staged by ${held.actor} at ${held.createdAt}: ${same ? 'the same as built here' : 'NOT what is built here'}.`);
    if (same) ids.push(held.id);
    else wrong.push(`${called(one)} is not what is built here: check out the commit it was staged from, or \`npm stage reject ${held.id}\`.`);
  }
  if (wrong.length) throw new Error(`Nothing was approved:\n${wrong.join('\n')}`);
  for (const [at, id] of ids.entries()) {
    console.log(`${called(packed[at]!)}:`);
    if (!(await npm(['stage', 'approve', id, '--registry', registry])).ok) throw new Error(`${called(packed[at]!)} was not approved, nor what comes after it. Run this again to go on from here.`);
  }
}

const STEPS = { stage, approve };

async function run(step: string | undefined, given: string | undefined): Promise<void> {
  if (!step || !Object.hasOwn(STEPS, step)) throw new Error(`Which step?  node publish.ts ${Object.keys(STEPS).join('|')}`);
  const registry = given ?? execFileSync('npm', ['config', 'get', 'registry'], { encoding: 'utf8' }).trim();
  console.log(`To ${registry}.`);
  const out = mkdtempSync(join(tmpdir(), 'publish-'));
  try {
    const left: Packed[] = [];
    for (const one of inOrder(packAll(out))) {
      if (await isThere(registry, one.about.name, one.about.version)) console.log(`${called(one)} is there already.`);
      else left.push(one);
    }
    await STEPS[step as keyof typeof STEPS](left, registry);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ options: { registry: { type: 'string' } }, allowPositionals: true });
  await run(positionals[0], values.registry).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
