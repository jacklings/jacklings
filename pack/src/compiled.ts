// A JackPack's code as it is published: JavaScript and its types, of the files its exports name and those they import, and
// of nothing else in its folder. Its comments stay in the types only. The packer brings its own TypeScript: no program of
// the project a JackPack is written in runs.

import { execFile } from 'node:child_process';
import { existsSync, globSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, parse, posix, relative, sep } from 'node:path';
import { envForOthers } from '@jacklings/engine';

const TSC = (): string => join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');

/** What decides what is made, the same for every JackPack; all else is as the project's tsconfig.json has it. */
const FIXED = {
  target: 'ES2023', module: 'NodeNext', moduleResolution: 'NodeNext', allowJs: true, checkJs: false, resolveJsonModule: true, allowImportingTsExtensions: true,
  rewriteRelativeImportExtensions: true, noEmit: false, noEmitOnError: true, composite: false, incremental: false, sourceMap: false, inlineSourceMap: false,
  declarationMap: false, declarationDir: null, importHelpers: false, skipLibCheck: true, types: [],
};
const CODE = { declaration: false, emitDeclarationOnly: false, removeComments: true };
const TYPES = { declaration: true, emitDeclarationOnly: true, removeComments: false };

/** The tsconfig.json for a folder, as TypeScript finds it: the nearest from it up. */
function configOf(folder: string): string | undefined {
  for (let at = folder; ; at = dirname(at)) {
    const config = join(at, 'tsconfig.json');
    if (existsSync(config)) return config;
    if (at === dirname(at)) return undefined;
  }
}

/** Runs the packer's TypeScript in a folder. What it finds wrong is thrown, each with its file, line and column. */
const tsc = (folder: string, config: string): Promise<void> => new Promise((done, failed) =>
  execFile(process.execPath, [TSC(), '--pretty', 'false', '-p', config], { cwd: folder, env: { ...envForOthers(), ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true, maxBuffer: 50_000_000 },
    (error, out, trouble) => (error ? failed(new Error(out.trim().replaceAll(/^(.+?)\((\d+),(\d+)\): /gm, '$1:$2:$3: ') || trouble.trim() || error.message)) : done())));

const IMPORT = /\b(?:from|import)\s*\(?\s*(['"])(\.{1,2}\/[^'"\n]+)\1/g;

/** Throws where a file made imports one that is not made with it. */
function whole(files: ReadonlyMap<string, string>): void {
  for (const [name, text] of files) {
    if (name.endsWith('.json')) continue;
    for (const [, , path] of text.replaceAll(/\/\*[\s\S]*?\*\//g, '').matchAll(IMPORT)) {
      const wanted = posix.join(posix.dirname(name), path!);
      if (!files.has(name.endsWith('.d.ts') ? wanted.replace(/(\.d)?\.[jt]s$/, '.d.ts') : wanted) && !files.has(wanted))
        throw new Error(`${name} needs ${path}, which is not built with it: a JackPack is built from the .ts files of its own folder.`);
    }
  }
}

/** The code of the JackPack in this folder, built from its `entries`, paths in it: each file made by its path, in one order. */
export async function compiled(folder: string, entries: readonly string[]): Promise<Map<string, string>> {
  const from = realpathSync(folder), { root } = parse(from), building = realpathSync(mkdtempSync(join(tmpdir(), 'jackpack-code-'))), out = join(building, 'out'), config = configOf(from);
  try {
    await Promise.all(Object.entries({ code: CODE, types: TYPES }).map(([name, options]) => {
      const file = join(building, `${name}.json`);
      writeFileSync(file, JSON.stringify({ ...config && { extends: config }, compilerOptions: { ...FIXED, ...options, rootDir: root, outDir: out }, files: entries.map(entry => join(from, entry)), include: [] }));
      return tsc(from, file);
    }));
    const made = join(out, relative(root, from));
    const files = new Map(globSync('**/*.{js,json,d.ts}', { cwd: made }).map(file => file.split(sep).join('/')).sort().map(file => [file, readFileSync(join(made, file), 'utf8')]));
    whole(files);
    return files;
  } finally {
    rmSync(building, { recursive: true, force: true });
  }
}
