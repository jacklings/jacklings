// Publishes every package here to npm: `node publish.ts [--registry <url>]`, by hand in a terminal, where npm asks for
// what it needs to let you (a one-time code, or its page). All are built first; each then goes after those it depends
// on. It stops at the first that fails, and run again goes on there: a version already on npm is passed over.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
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

async function publishAll(given: string | undefined): Promise<void> {
  const registry = given ?? execFileSync('npm', ['config', 'get', 'registry'], { encoding: 'utf8' }).trim(), to = ['--registry', registry];
  try {
    console.log(`To ${registry}, as ${execFileSync('npm', ['whoami', ...to], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()}.`);
  } catch {
    throw new Error(`You are not logged in at ${registry}. First:  npm login --registry ${registry}`);
  }
  const out = mkdtempSync(join(tmpdir(), 'publish-'));
  try {
    for (const { about: { name, version }, file } of inOrder(packAll(out))) {
      if (await isThere(registry, name, version)) {
        console.log(`${name} ${version} is there already.`);
        continue;
      }
      try {
        execFileSync('npm', ['publish', file, '--access', 'public', ...to], { stdio: 'inherit' });
      } catch {
        throw new Error(`${name} ${version} was not published, nor what comes after it. Run this again to go on from here.`);
      }
      console.log(`${name} ${version} is published.`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { registry: { type: 'string' } } });
  await publishAll(values.registry).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
