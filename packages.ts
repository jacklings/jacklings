// Makes the npm package of every package here: `node packages.ts <folder>` writes their tarballs there, and
// publish.ts publishes them; `node packages.ts <folder> @jacklings/stage@0.2.9` only of those named, as these versions,
// for a project in development (recorder/src/checkout.ts). Here a package runs as TypeScript; Node runs none inside node_modules, so a
// package is published as JavaScript with its types: built into a copy of its own, whose package.json
// points at them (`published`). One that has a build of its own (a `prepare`) is built by that first.
// What is under MIT is packed only if it reaches nothing that is not (`reaching`),
// and any package only if its README's links lead somewhere on npm too (`lostLinks`).

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';

export interface About {
  name: string;
  version: string;
  license?: string;
  exports?: Record<string, string | object>;
  bin?: Record<string, string>;
  files?: string[];
  scripts?: Record<string, string>;
  dependencies?: object;
  peerDependencies?: object;
  optionalDependencies?: object;
  devDependencies?: object;
  /** Made of this checkout as it is, for a project in development: nobody else has it. */
  checkout?: true;
}

export interface Package { folder: string; about: About }

const HERE = import.meta.dirname;
const TSC = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
const read = <Read>(file: string): Read => JSON.parse(readFileSync(file, 'utf8')) as Read;
const SOURCE = /^\.\/src\/(.+)\.ts$/;

export const packageIn = (folder: string): Package => ({ folder, about: read<About>(join(folder, 'package.json')) });
/** Every package here, as the workspaces of package.json name them. */
export const PACKAGES: Package[] = read<{ workspaces: string[] }>(join(HERE, 'package.json')).workspaces.map(name => packageIn(join(HERE, name)));

const IMPORT = /\b(?:from|import|require)\s*\(?\s*(['"])([^'"\n]+)\1/g;
const NAME = /^(?:@[^/]+\/)?[^/]*/;

/** The code of a folder: each file of it, and each example in its Markdown. */
function codeIn(folder: string): { file: string; code: string }[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const file = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : codeIn(file);
    if (/\.[mc]?[jt]sx?$/.test(file)) return [{ file, code: readFileSync(file, 'utf8') }];
    return file.endsWith('.md') ? [...readFileSync(file, 'utf8').matchAll(/^```\w*\n(.*?)^```/gms)].map(([, code]) => ({ file, code: code! })) : [];
  });
}

/** What a package under MIT reaches that is not, a sentence each: what it depends on when installed, and what its code and
 *  examples import. A test, which imports node:test, may import anything. */
export function reaching({ folder, about }: Package): string[] {
  if (about.license !== 'MIT') return [];
  const wrong = (name: string) => PACKAGES.some(one => one.about.name === name && one.about.license !== 'MIT');
  const needed = Object.keys({ ...about.dependencies, ...about.peerDependencies, ...about.optionalDependencies }).filter(wrong);
  const imported = codeIn(folder).flatMap(({ file, code }) => {
    const names = [...code.matchAll(IMPORT)].map(([, , path]) => path!);
    if (names.includes('node:test')) return [];
    return names.map(path => (path.startsWith('.') ? PACKAGES.find(one => `${resolve(dirname(file), path)}${sep}`.startsWith(`${one.folder}${sep}`))?.about.name : NAME.exec(path)![0]))
      .filter((name): name is string => name !== undefined && wrong(name)).map(name => `${file} imports ${name}`);
  });
  return [...needed.map(name => `${about.name} depends on ${name}`), ...imported];
}

/** The links of a package's README that npm's page of it cannot follow: all but to the web, or within the README. */
export const lostLinks = ({ folder }: Package): string[] => [...readFileSync(join(folder, 'README.md'), 'utf8').matchAll(/\]\(([^)\s]+)|\b(?:href|src)="([^"]+)"/g)]
  .map(([, link, attribute]) => (link ?? attribute)!).filter(link => !/^(https:\/\/|mailto:|#)/.test(link));

/** `./src/x.ts` as it is published. */
const built = (path: string, as: 'js' | 'd.ts'): string => path.replace(SOURCE, `./dist/$1.${as}`);

const exportsOf = (exports: Record<string, string | object>): Record<string, string | object> =>
  Object.fromEntries(Object.entries(exports).map(([key, path]) => [key, typeof path === 'string' && SOURCE.test(path) ? { types: built(path, 'd.ts'), default: built(path, 'js') } : path]));

const isTyped = ({ exports, bin }: About): boolean => [...Object.values(exports ?? {}), ...Object.values(bin ?? {})].some(path => typeof path === 'string' && SOURCE.test(path));

/** A package's package.json as it is published. */
export function aboutPublished(about: About): About {
  const { scripts, devDependencies, ...rest } = about;
  return {
    ...rest,
    ...isTyped(about) && {
      ...about.exports && { exports: exportsOf(about.exports) },
      ...about.bin && { bin: Object.fromEntries(Object.entries(about.bin).map(([name, path]) => [name, built(path, 'js')])) },
      files: (about.files ?? ['src']).map(file => (file === 'src' ? 'dist' : file)),
    },
  };
}

/** Puts a package into a folder as it is published: what its `files` name, its README and its licence; its TypeScript
 *  built; its package.json without what only this repository needs. */
export function published({ folder, about }: Package, into: string): void {
  const typed = isTyped(about), files = about.files ?? ['src'];
  mkdirSync(into, { recursive: true });
  for (const file of [...globSync(files.filter(file => !typed || file !== 'src'), { cwd: folder }), ...['README.md', 'LICENSE'].filter(file => existsSync(join(folder, file)))])
    cpSync(join(folder, file), join(into, file), { recursive: true, filter: path => basename(path) !== '.DS_Store' });
  if (typed) compiled(folder, join(into, 'dist'));
  writeFileSync(join(into, 'package.json'), `${JSON.stringify(aboutPublished(about), null, 2)}\n`);
}

/** A package's TypeScript as JavaScript, with its types. */
function compiled(folder: string, outDir: string): void {
  const at = mkdtempSync(join(tmpdir(), 'compiling-')), config = join(at, 'tsconfig.json');
  try {
    writeFileSync(config, JSON.stringify({
      extends: join(folder, 'tsconfig.json'),
      compilerOptions: { noEmit: false, declaration: true, rewriteRelativeImportExtensions: true, rootDir: join(folder, 'src'), outDir, typeRoots: [join(HERE, 'node_modules', '@types')] },
      include: [join(folder, 'src')],
    }));
    execFileSync(process.execPath, [TSC, '-p', config], { stdio: 'inherit' });
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
}

/** Writes the tarball of every package here, or of these, into a folder. → each package's file. */
export function packAll(out: string, packages = PACKAGES): { about: About; file: string }[] {
  mkdirSync(out, { recursive: true });
  return packages.map(one => {
    const wrong = reaching(one);
    if (wrong.length) fail(`What is under MIT must not need what is not:\n${wrong.join('\n')}`);
    const lost = lostLinks(one);
    if (lost.length) fail(`The README of ${one.about.name} is shown on npm: its links are whole addresses, but not ${lost.join(', ')}`);
    if (one.about.scripts?.prepare) execFileSync('npm', ['run', 'prepare', '--silent'], { cwd: one.folder, stdio: ['ignore', 'ignore', 'inherit'] });
    const copy = mkdtempSync(join(tmpdir(), 'package-'));
    try {
      published(one, copy);
      return { about: one.about, file: join(out, execFileSync('npm', ['pack', '--pack-destination', out, '--silent'], { cwd: copy, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim().split('\n').at(-1)!) };
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });
}

function fail(why: string): never {
  throw new Error(why);
}

/** A package's package.json as one version of this checkout: it needs those beside it in that version too. */
export function ofCheckout(about: About, version: string): About {
  const names = new Set(PACKAGES.map(one => one.about.name));
  const needs = (needed: object | undefined) => needed && Object.fromEntries(Object.entries(needed).map(([name, range]) => [name, names.has(name) ? `^${version}` : range]));
  const { dependencies, peerDependencies } = about;
  return { ...about, version, checkout: true, ...dependencies && { dependencies: needs(dependencies)! }, ...peerDependencies && { peerDependencies: needs(peerDependencies)! } };
}

/** The package this names with a version, `@jacklings/stage@0.2.9`, as that version. */
function asVersion(named: string): Package {
  const at = named.lastIndexOf('@'), one = PACKAGES.find(({ about }) => about.name === named.slice(0, at)) ?? fail(`There is no package ${named} here.`);
  return { ...one, about: ofCheckout(one.about, named.slice(at + 1)) };
}

if (process.argv[1] === import.meta.filename) {
  const [out, ...named] = process.argv.slice(2);
  packAll(resolve(out ?? fail('Where to?  node packages.ts <folder>')), named.length ? named.map(asVersion) : PACKAGES);
}
