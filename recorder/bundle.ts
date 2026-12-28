// Bundles the recorder into one folder that runs without the repository, as the desktop app ships it:
// `node bundle.ts <folder>`.
// It is for this kind of computer, or for the one asked for, and the same whichever it is made on: what it needs of npm is fetched.

import { execFileSync } from 'node:child_process';
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { filesBuiltIn, noticesOf, type Notice } from '@jacklings/player/notices';
import { packageIn, published } from '../packages.ts';
import { BESIDE, packageFolder, PLAYER, RECORDER, SHIPPED, THREE } from './src/parts.ts';

const HERE = import.meta.dirname;

/** A kind of computer, as npm and Node.js name it. */
export type Computer = { os: string; cpu: string };
const THIS: Computer = { os: process.platform, cpu: process.arch };

/** A package as package-lock.json has it; `link`: one of this repository, in the folder `resolved`. */
type Locked = { version: string; resolved: string; integrity: string; link?: true; os?: string[]; cpu?: string[]; dependencies?: object; optionalDependencies?: object };
const REPO = join(HERE, '..');
const LOCK = (JSON.parse(readFileSync(join(REPO, 'package-lock.json'), 'utf8')) as { packages: Record<string, Locked> }).packages;

const isFor = ({ os, cpu }: Computer, about: Locked) => (about.os?.includes(os) ?? true) && (about.cpu?.includes(cpu) ?? true);

/** A package of npm, as package-lock.json names it, fetched into a folder. Not taken from node_modules: a package's
 *  install script may have changed it there, for this computer. */
function fetched(name: string, { resolved, integrity }: Locked, into: string): void {
  const packing = mkdtempSync(join(tmpdir(), 'jacklings-bundle-'));
  try {
    const [packed] = JSON.parse(execFileSync('npm', ['pack', resolved, '--json', '--prefer-offline', '--ignore-scripts', '--pack-destination', packing], { encoding: 'utf8', shell: process.platform === 'win32' })) as { filename: string; integrity: string }[];
    if (packed?.integrity !== integrity) throw new Error(`${name} is not what package-lock.json names.`);
    mkdirSync(into, { recursive: true });
    execFileSync('tar', ['-xzf', join(packing, packed.filename), '--strip-components', '1', '-C', into]);
  } finally {
    rmSync(packing, { recursive: true, force: true });
  }
}

function withAllItNeeds(name: string, modules: string, computer: Computer, done = new Set<string>()): void {
  if (done.has(name)) return;
  done.add(name);
  const locked = LOCK[`node_modules/${name}`];
  if (!locked) throw new Error(`package-lock.json has no ${name}.`);
  if (!isFor(computer, locked)) return;
  const about = locked.link ? LOCK[locked.resolved]! : locked;
  if (locked.link) published(packageIn(join(REPO, locked.resolved)), join(modules, name));
  else fetched(name, locked, join(modules, name));
  for (const needed of Object.keys({ ...about.dependencies, ...about.optionalDependencies })) withAllItNeeds(needed, modules, computer, done);
}

/** Every package in a node_modules folder, by its package.json. */
const packagesIn = (modules: string): string[] => globSync(['*/package.json', '@*/*/package.json'], { cwd: modules }).map(file => join(modules, file));

/** The files of three.js the player loads, by their paths in it. */
async function loadedOfThree(modules: string): Promise<string[]> {
  const three = packageFolder(THREE);
  const { metafile } = await build({ metafile: true, write: false, absWorkingDir: three, entryPoints: [join(modules, PLAYER, 'dist', 'player.js')], nodePaths: [join(three, '..')], bundle: true, format: 'esm', outdir: 'out', logLevel: 'silent' });
  return Object.keys(metafile.inputs).filter(file => !file.startsWith('..'));
}

/** Answers the licences of what of others the folder holds, bundled or beside. */
export async function bundle(out: string, computer: Computer = THIS): Promise<Notice[]> {
  const modules = join(out, 'node_modules');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(modules, { recursive: true });
  const { metafile } = await build({ metafile: true, absWorkingDir: HERE, entryPoints: { cli: join(HERE, 'src', 'cli.ts') }, outdir: out, bundle: true, platform: 'node', format: 'esm', target: 'node24', external: BESIDE, logLevel: 'silent' });
  for (const name of [...SHIPPED, PLAYER]) published(packageIn(packageFolder(name)), join(modules, name));
  for (const part of ['package.json', 'LICENSE', ...await loadedOfThree(modules)]) cpSync(join(packageFolder(THREE), part), join(modules, THREE, part));
  for (const part of ['package.json', 'LICENSE']) cpSync(join(HERE, part), join(modules, RECORDER, part));
  for (const name of BESIDE) withAllItNeeds(name, modules, computer);
  for (const map of globSync('**/*.map', { cwd: modules })) rmSync(join(modules, map));
  return noticesOf([...filesBuiltIn(metafile, HERE), ...packagesIn(modules)]);
}

if (process.argv[1] === import.meta.filename) {
  const [out] = process.argv.slice(2);
  if (!out) throw new Error('Into which folder?  node bundle.ts <folder>');
  await bundle(out);
  console.log(`The recorder is in ${out}: node ${join(out, 'cli.js')} serve`);
}
