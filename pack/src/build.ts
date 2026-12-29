// Builds a stage or a lens from a folder of TypeScript: one rules file with nothing of Node in it, the same
// from the same folder on any computer. The SDK comes from here; all else it imports by a name of a package,
// like its JackPacks, as TypeScript finds it: in its node_modules, or where its tsconfig's paths point.

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type BuildFailure, type Loader, type PartialMessage, type Plugin, type PluginBuild } from 'esbuild';
import { BUILT_IN_MODULE, BUILT_IN_PACK, cardOf, entrySource, versionIn, isAuthorsPack, KIND_NAMES, KINDS, SDK_PACKAGES, holdsNothing, manifestOf, usual, type Beside, type Built, type Host, type Kind, type Scenery, type PackRef, type StageDefinition, type TraitAbout } from '@jacklings/host';
import { asId } from '@jacklings/scene';
import { chance, opened, RULES, USUAL_LIMITS, whereOf, withMap, type Limits } from '@jacklings/engine';

export interface Building {
  folder: string;
  id: string;
  version?: number;
  limits?: Limits;
  /** Filled with the folders of the packages it is built from besides its own, as they are on this computer. */
  from?: Set<string>;
}

const LOADERS: Record<string, Loader> = { '.ts': 'ts', '.js': 'js', '.mjs': 'js', '.json': 'json' };
const NAMESPACE = 'built';
/** What its entry starts it with. */
const GUEST = '@jacklings/host/guest';

/** What a folder is, by its entry file. */
export function kindIn(folder: string): Kind {
  const found = KIND_NAMES.filter(kind => existsSync(join(folder, KINDS[kind].entry)));
  if (found.length === 1) return found[0]!;
  const expected = 'a stage\'s is stage.ts (export default defineStage({ … })), a lens\'s lens.ts (export default lens({ … }))';
  throw new Error(found.length ? `This folder has more than one entry (${found.map(kind => KINDS[kind].entry).join(', ')}): a folder holds one stage or one lens.`
    : `This folder has no entry: ${expected}.`);
}

interface Root { folder: string; name: string; version?: unknown; sdk?: true; sideEffects?: boolean }

const within = (root: Root, file: string): boolean => {
  const from = relative(root.folder, file);
  return !!from && !from.startsWith('..') && !isAbsolute(from);
};
const posix = (path: string): string => path.split(sep).join('/');

function packageOf(file: string): Root {
  for (let folder = dirname(file); ; folder = dirname(folder)) {
    const about = join(folder, 'package.json');
    if (existsSync(about)) {
      const { name, version, sideEffects } = JSON.parse(readFileSync(about, 'utf8')) as { name?: string; version?: unknown; sideEffects?: boolean };
      return { folder, name: name ?? posix(relative(dirname(folder), folder)), ...version !== undefined && { version }, ...sideEffects === false && { sideEffects } };
    }
    if (folder === dirname(folder)) throw new Error(`${file} belongs to no package.`);
  }
}

/** The name of the package an import is of: `@mia/fences` of `@mia/fences/gates`, `tools` of `tools/sub`. */
const packNameOf = (path: string): string => path.split('/').slice(0, path.startsWith('@') ? 2 : 1).join('/');

/** What an error of a package that is not there says it is of. */
interface Lack { lacks: string }

/** A module of a package that its project has not. */
function notThere(path: string): PartialMessage & { detail: Lack } {
  const name = packNameOf(path), add = isAuthorsPack(name) ? ` If it is a JackPack this project does not have yet:  npx jacklings add ${name}` : '';
  return { text: `There is no "${path}": install it (npx jacklings install), or give its path in tsconfig.json.${add}`, detail: { lacks: name } };
}

/** It does not build, as packages it imports are not there: `lacks`, by name. */
export class Lacking extends Error {
  readonly lacks: string[];
  constructor(message: string, lacks: string[]) {
    super(message);
    this.lacks = lacks;
  }
}

/** `against`: the SDK packages it imports are added to it; `imported`: the modules of other packages it imports, by the name it imports each by, with its package. */
function resolving(building: Building, against: Set<string>, imported: Map<string, Root>): Plugin {
  const own: Root = { folder: realpathSync(resolve(building.folder)), name: '' };
  const files = new Map<string, { file: string; root: Root }>();
  const named = (root: Root, file: string) => {
    const name = [root.name, posix(relative(root.folder, file))].filter(Boolean).join('/');
    files.set(name, { file, root });
    return { path: name, namespace: NAMESPACE, ...root.sideEffects === false && { sideEffects: false } };
  };
  const fileAt = (path: string) => {
    const file = [path, `${path}.ts`, `${path}.js`, join(path, 'index.ts')].find(file => existsSync(file) && statSync(file).isFile());
    return file && realpathSync(file);
  };
  const fromSdk = (path: string) => {
    let file: string;
    try { file = fileURLToPath(import.meta.resolve(path)); } catch { return { errors: [{ text: `There is no "${path}".` }] }; }
    return named({ ...packageOf(file), sdk: true }, file);
  };
  const fromPackage = async (esbuild: PluginBuild, path: string, from: { file: string }, kind: NonNullable<Parameters<PluginBuild['resolve']>[1]>['kind']) => {
    const found = await esbuild.resolve(path, { resolveDir: dirname(from.file), kind, pluginData: NAMESPACE });
    if (found.errors.length || !found.path) return { errors: [notThere(path)] };
    const file = realpathSync(found.path), root = packageOf(file);
    if (root.folder !== own.folder) building.from?.add(root.folder);
    if (!path.startsWith('.') && root.folder !== own.folder) {
      const called = packNameOf(path);
      if (root.name !== called) return { errors: [{ text: `"${called}" is imported, but the package found for it is called ${root.name} (${root.folder}): install again (npx jacklings install), or import it by its name.` }] };
      imported.set(path, root);
    }
    return named(root.folder === own.folder ? own : root, file);
  };

  return {
    name: 'jacklings-build',
    setup(esbuild) {
      esbuild.onResolve({ filter: /.*/ }, async ({ path, importer, kind, pluginData }) => {
        if (kind === 'entry-point' || pluginData === NAMESPACE) return undefined;
        const from = files.get(importer) ?? { file: join(own.folder, 'entry'), root: own };
        if (path.startsWith('.')) {
          const file = fileAt(resolve(dirname(from.file), path));
          if (!file) return { errors: [{ text: `There is no file "${path}".` }] };
          if (!within(from.root, file)) return { errors: [{ text: `"${path}" lies outside its package: what is built, is built from its own files and the packages it imports.` }] };
          return named(from.root, file);
        }
        if (path.startsWith('node:')) return { errors: [{ text: `"${path}" is not there for a stage or a lens: nothing of Node is.` }] };
        if (from.root.sdk) return fromSdk(path);
        const open = SDK_PACKAGES.find(open => path === open || path.startsWith(`${open}/`));
        if (open) {
          against.add(open);
          return fromSdk(path);
        }
        if (path === GUEST && !files.has(importer)) return fromSdk(path);
        return fromPackage(esbuild, path, from, kind);
      });
      esbuild.onLoad({ filter: /.*/, namespace: NAMESPACE }, ({ path }) => {
        const { file } = files.get(path)!;
        return { contents: readFileSync(file, 'utf8'), loader: LOADERS[extname(file)] ?? 'ts' };
      });
    },
  };
}

const unnamed = (file: string): string => file.replace(new RegExp(`^${NAMESPACE}:`), '');

function failure(error: unknown): Error {
  const errors = (error as Partial<BuildFailure>).errors;
  if (!errors?.length) return error as Error;
  const message = errors.map(({ text, location }) => (location ? `${unnamed(location.file)}:${location.line}:${location.column + 1}: ${text}` : text)).join('\n');
  const lacks = new Set(errors.flatMap(({ detail }) => (detail as Lack | undefined)?.lacks ?? []));
  return lacks.size ? new Lacking(message, [...lacks]) : new Error(message);
}

/** Bundled into rules from an entry the host writes (see `entrySource`). */
function bundled(building: Building, entry: string, modules: readonly [path: string, pack: string][], against: Set<string>, imported: Map<string, Root>) {
  return build({
    stdin: { contents: entrySource(entry, modules), sourcefile: 'entry', loader: 'ts' },
    bundle: true, format: 'iife', platform: 'neutral', target: 'es2022', charset: 'utf8', legalComments: 'none', mainFields: ['module', 'main'],
    write: false, outfile: RULES, sourcemap: 'external', sourcesContent: false, logLevel: 'silent',
    plugins: [resolving(building, against, imported)],
  }).then(result => {
    const code = result.outputFiles.find(file => file.path.endsWith('.js'))!.text;
    const map = JSON.parse(result.outputFiles.find(file => file.path.endsWith('.map'))!.text) as { version: number; sources: string[]; names: string[]; mappings: string };
    return withMap(code, { version: map.version, sources: map.sources.map(unnamed), names: map.names, mappings: map.mappings });
  }, error => { throw failure(error); });
}

/** Built twice: first to find the other packages it imports, then with their modules handed to its guest, each with its package, which tells whose each trait is.
 * `packs`: those packages, its JackPacks, with their versions. */
async function rulesOf(building: Building, entry: string): Promise<{ rules: string; against: Set<string>; packs: PackRef[] }> {
  const against = new Set<string>(), imported = new Map<string, Root>();
  await bundled(building, entry, [], against, imported);
  const modules = [...against.has(BUILT_IN_PACK) ? [[BUILT_IN_MODULE, BUILT_IN_PACK] as [string, string]] : [], ...[...imported].map(([path, { name }]): [string, string] => [path, name])]
    .sort(([one], [other]) => (one < other ? -1 : 1));
  const packs = new Map([...imported.values()].map(({ name, version: npm }) => {
    const version = versionIn(npm);
    if (version === null) throw new Error(`The package ${name} it imports is no JackPack: its version is ${npm}, and a JackPack's is one number, <n>.0.0 to npm. If it is one, ask for it as "*" in the project's package.json, as a new project does, and install the project again.`);
    return [name, { name, version }];
  }));
  return { rules: await bundled(building, entry, modules, against, imported), against, packs: [...packs.values()].sort((one, other) => (one.name < other.name ? -1 : 1)) };
}

/** The packages a stage's or a lens's own files import, by name, whether they are there or not; of one that does not build, as far as its files can be read. */
export async function importedBy(folder: string): Promise<string[]> {
  const found = new Set<string>();
  await build({
    entryPoints: [join(folder, KINDS[kindIn(folder)].entry)], bundle: true, write: false, format: 'esm', logLevel: 'silent',
    plugins: [{
      name: 'jacklings-imports',
      setup: esbuild => esbuild.onResolve({ filter: /^[^.]/ }, ({ path, kind }) => {
        if (kind === 'entry-point') return undefined;
        found.add(packNameOf(path));
        return { path, external: true };
      }),
    }],
  }).catch(() => {});
  return [...found];
}

/** The traits the JackPack in this folder lists: those it exports and what they bring, asked in the sandbox, as a stage built with them asks them. Its traits are imported by its name. */
export async function traitsOf(folder: string, from?: Building['from']): Promise<TraitAbout[]> {
  const { name } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name?: string };
  if (!name) throw new Error(`The package.json in ${folder} names no package.`);
  const held = opened((await rulesOf({ folder, id: '', from }, name)).rules, USUAL_LIMITS);
  try {
    return held.described.jackpack ?? [];
  } finally {
    held.close();
  }
}

/** Nothing happens on it: a stage is only asked what is there as it starts. */
function stillHost(minutes: number): Host {
  let written = 0;
  return {
    began: 0, minutes, write: () => written++, tell() {}, because: () => () => {}, begin() {}, end: () => false, jacklings: [], copy: () => { throw new Error('Nothing happens here.'); },
    random: chance(0), now: () => 0, left: () => null, after: () => () => {}, quiet: () => false, mind: () => { throw new Error('Nothing happens here.'); },
  };
}

const previewOf = (stage: StageDefinition): Scenery => stage.create(usual(stage.settings), stillHost(stage.minutes.usual)).scenery();

const versionOf = (name: string): string => (JSON.parse(readFileSync(join(packageOf(fileURLToPath(import.meta.resolve(name))).folder, 'package.json'), 'utf8')) as { version: string }).version;

/** The version of the SDK here, to tell whether a stage or a lens was built against an older one. */
export const sdk = (): string => versionOf(SDK_PACKAGES[0]!);

export async function built(building: Building): Promise<Built> {
  asId(building.id);
  const { rules, against, packs } = await rulesOf(building, `./${KINDS[kindIn(building.folder)].entry}`);
  let held: ReturnType<typeof opened>;
  try {
    held = opened(rules, building.limits ?? USUAL_LIMITS);
  } catch (error) {
    throw placed(error);
  }
  try {
    if (holdsNothing(held)) throw new Error(`Its ${KINDS[kindIn(building.folder)].entry} exports no ${kindIn(building.folder)} by default.`);
    const { card, ...made } = manifestOf(held, { id: building.id, version: building.version ?? 1, packs, sdk: versionOf(SDK_PACKAGES.find(name => against.has(name)) ?? SDK_PACKAGES[0]!) });
    return { ...made, rules, preview: held.stage ? previewOf(held.stage) : null, card: cardOf(card, besideIn(building.folder)) };
  } catch (error) {
    throw placed(error);
  } finally {
    held.close();
  }
}

/** The files in a folder of any kind, each by its name spelled exactly so, as a packed one is found by it anywhere. */
export const besideIn = (folder: string): Beside => file => (readdirSync(folder).includes(file) ? new Uint8Array(readFileSync(join(folder, file))) : null);

function placed(error: unknown): Error {
  const where = whereOf(error), given = error instanceof Error ? error : new Error(String(error));
  return where && !given.message.includes(where) ? Object.assign(new Error(`${where}: ${given.message}`, { cause: error }), { stack: given.stack }) : given;
}
