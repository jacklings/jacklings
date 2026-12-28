// Makes the npm package of every package here: `node packages.ts <folder>` writes their tarballs there, and
// publish.ts publishes them. Here a package runs as TypeScript; Node runs none inside node_modules, so a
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

/** Puts a package into a folder as it is published: what its `files` name, its README and its licence; its TypeScript
 *  built; its package.json without what only this repository needs. */
export function published({ folder, about }: Package, into: string): void {
  const typed = [...Object.values(about.exports ?? {}), ...Object.values(about.bin ?? {})].some(path => typeof path === 'string' && SOURCE.test(path));
  const files = about.files ?? ['src'];
  mkdirSync(into, { recursive: true });
  for (const file of [...globSync(files.filter(file => !typed || file !== 'src'), { cwd: folder }), ...['README.md', 'LICENSE'].filter(file => existsSync(join(folder, file)))])
    cpSync(join(folder, file), join(into, file), { recursive: true, filter: path => basename(path) !== '.DS_Store' });
  if (typed) compiled(folder, join(into, 'dist'));
  const { scripts, devDependencies, ...rest } = about;
  writeFileSync(join(into, 'package.json'), `${JSON.stringify({
    ...rest,
    ...typed && {
      ...about.exports && { exports: exportsOf(about.exports) },
      ...about.bin && { bin: Object.fromEntries(Object.entries(about.bin).map(([name, path]) => [name, built(path, 'js')])) },
      files: files.map(file => (file === 'src' ? 'dist' : file)),
    },
  }, null, 2)}\n`);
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

/** Writes the tarball of every package here into a folder. → each package's file. */
export function packAll(out: string): { about: About; file: string }[] {
  mkdirSync(out, { recursive: true });
  return PACKAGES.map(one => {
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

if (process.argv[1] === import.meta.filename) packAll(resolve(process.argv[2] ?? fail('Where to?  node packages.ts <folder>')));
