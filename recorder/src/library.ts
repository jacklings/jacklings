// The library: the stages and lenses of this computer, and the JackPacks written in projects lent. One's own are lent
// from their folders for a while: built at once and again on every save, of their own files or of the packages they
// are built from, always as LOCAL's. Installed ones run as their author built them: from the platform, the starter
// set too, or from a file.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, realpathSync, rmSync, statSync, watch, type FSWatcher } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { ADDED } from '@jacklings/create';
import { loaded, writeWhole, type Loaded } from '@jacklings/engine';
import { built, foldersIn, isAuthors, isOwnFolder, isProject, jackpackAt, Lacking, noProject, OWN_NAME, packedJackPack, projectOf, sdk, shared, writtenIn, type Own, type SharedAs } from '@jacklings/pack';
import { buildOf, cardIn, circleProblem, holdsNothing, inOrder, KIND_NAMES, KINDS, WORDS, kindOf, kindOfFile, manifestOf, NOT_BUILT, fromFile, said, textOf, toFile, type Built, type Card, type CardText, type JackPack, type Kind, type LensKinds, type PackRef, type Shelf, type TraitAbout, type TraitRef } from '@jacklings/host';
import type { Home } from './home.ts';
import { behindIn, usesOf, type Used } from './jackpacks.ts';
import { broughtIn, installedAt, isInstalled } from './parts.ts';

/** Where it comes from: a file installed, or a folder lent. */
export type Origin = 'installed' | 'lent';

interface Keeping {
  /** A JackPack's: its npm name. */
  id: string;
  origin: Origin;
  /** Of one lent: where it is read from. */
  folder?: string;
  /** Why its newest source does not build. */
  error: string | null;
  /** The packages its newest source imports that are not there, by name: why it does not build. */
  lacks: string[];
  /** Of one lent: each folder its last build read, its own and those of the packages it was built from, with what
   * was in it then (`stampOf`). */
  read: Map<string, string>;
  /** When this recorder last built it, or tried to, or loaded its file (ms); null before. */
  builtAt: number | null;
}

/** A stage or a lens, with its last good build. */
export interface FiledKept extends Keeping { kind: Kind; built: Built | null }

/** A JackPack written in a project, with its last good build: what it is, its traits as its code makes them. */
export interface JackPackKept extends Keeping { kind: 'jackpack'; origin: 'lent'; folder: string; jackpack: JackPack | null }

export type Kept = FiledKept | JackPackKept;

/** A card as the library lists it: whether it has a cover, which is served on its own, as the text of its licence is. */
export type CardListed = CardText & { cover: boolean };

const listedCard = (card: Card): CardListed => ({ ...textOf(card), cover: card.cover !== null });

/** A stage, a lens or a JackPack as the library lists it; all after `builtAt` is of its last good build, if it has one:
 * its version and its card first. */
interface Listed { id: string; origin: Origin; folder?: string; state: 'built' | 'broken'; error: string | null; lacks?: string[]; builtAt: number | null; version?: number; card?: CardListed }

/** A stage or a lens: a file of its own once built. */
/** Of a lens that built, also what it `uses` and `makes`. */
export interface FiledAbout extends Listed, Partial<LensKinds> {
  kind: Kind; build?: string; sdk?: string; newerSdk?: boolean; packs?: PackRef[]; traits?: TraitRef[];
}

/** A JackPack written in a project: no file of its own but code a stage is built with, so without `build`, `sdk` and
 * `newerSdk`; the traits it lists. */
export interface JackPackAbout extends Listed {
  kind: 'jackpack'; traits?: TraitAbout[];
  build?: undefined; sdk?: undefined; newerSdk?: undefined; packs?: undefined;
}

export type KeptAbout = FiledAbout | JackPackAbout;

export interface LensKept extends LensKinds {
  id: string;
  card: Card;
  origin: Origin;
  build: string;
}

/** A claim on an id that is refused, and why: a folder lent with an id another folder lent holds. */
export type Claim = { id: string; from: 'lent'; folder: string; error: string };

/** Why a folder cannot be lent, else null: only a folder with a stage or a lens, or a project, can. */
export function notLendable(folder: string): string | null {
  const never = noProject(folder);
  if (never) return `${never}: lend a project, or a folder with a stage or a lens.`;
  if (!existsSync(folder)) return `There is no folder ${folder}.`;
  if (isOwnFolder(folder) || isProject(folder)) return null;
  return `${folder} is no project (it has no package.json) and holds no ${KIND_NAMES.map(kind => KINDS[kind].entry).join(' or ')}: lend a project, or a folder with a stage or a lens.`;
}

/** What became of a stage or a lens lent: built, broken (`error` says why), or gone from the list; or of a folder in the
 * lending that is refused: it could not be read, or what it holds is not taken (`error` says why); or of the project
 * a folder lent is, or is in: whether it is installed (`isInstalled`). */
export type Change =
  | Pick<KeptAbout, 'id' | 'state' | 'error' | 'builtAt'>
  | { id: string; state: 'gone'; error: null }
  | { folder: string; state: 'refused'; error: string }
  | ProjectSaid;

/** A project as a lending tells of it: whether it is installed (`isInstalled`), whether what it installed is behind what
 * installing it would bring now (`behindIn`), what it brings in that is not there (`broughtIn`), and the JackPacks it uses. */
export interface ProjectSaid { project: string; installed: boolean; behind: boolean; missing: string[]; uses: Used[] }

/** A project as last looked at in a lending: what is said of it, when npm last finished installing it, what its
 * JackPacks used were last read from, and the line said last. */
interface ProjectLooked { installed: boolean; at: number | null; read: string; said: string; asked: number }

/** Folders lent to the library: what is in them is listed and built, but not remembered, until `end`. */
export interface Lending { end(): void }

interface Lent {
  roots: string[];
  ids: Set<string>;
  heard: (change: Change) => void;
  /** By folder: what tells of stages and lenses that come or go in it. */
  watchers: Map<string, FSWatcher>;
  rescanSoon: () => void;
  /** The folders refused, by why: each said once. */
  refused: Map<string, string>;
  /** Of those, the ones refused for an id another folder holds. */
  claims: Claim[];
  /** By project, as last looked at. */
  projects: Map<string, ProjectLooked>;
  ended: boolean;
}

/** How each is called, so that two folders lent cannot hold one. */
const CALLED: Record<Shelf, string> = { stage: "a stage is called by its folder's name", lens: "a lens is called by its folder's name", jackpack: 'a JackPack is called by its npm name' };

/** When a file was last saved, and its size: it differs once it is saved again; '' while there is none. */
function savedAt(file: string): string {
  const found = statSync(file, { throwIfNoEntry: false });
  return found ? `${found.size}:${found.mtimeMs}` : '';
}

/** How long after a save a folder is looked at: saves come in bursts. */
const SETTLED = 150;
/** How often the folders watched are looked at anyway: a watcher can miss a save (macOS drops events while other
 * watchers of the process come or go), what is on disk cannot. */
const LOOKED = 1000;

/** Calls `then` once things have settled: SETTLED after the last call. */
function settling(then: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(then, SETTLED);
  };
}

/** What is in a folder, in short: every file's path, size and time of its last save, outside `node_modules` and
 * dot-folders. It differs once a file is saved, comes or goes. */
function stampOf(folder: string): string {
  const hash = createHash('sha1');
  const walk = (at: string) => {
    let entries;
    try {
      entries = readdirSync(at, { withFileTypes: true });
    } catch {
      return;
    }
    for (const { name } of entries.sort((one, other) => (one.name < other.name ? -1 : 1))) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const path = join(at, name);
      try {
        const found = statSync(path);
        if (found.isDirectory()) walk(path);
        else hash.update(`${path}\0${found.size}\0${found.mtimeMs}\n`);
      } catch {
        // Gone while it was looked at: the next look sees that.
      }
    }
  };
  walk(folder);
  return hash.digest('base64url');
}

const numbers = (version: string): number[] => version.split('.').map(part => Number.parseInt(part, 10) || 0);
const older = (one: string, other: string): boolean => {
  const [a, b] = [numbers(one), numbers(other)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
};

export class Library {
  readonly sdk = sdk();
  private readonly home: Home;
  private readonly kept = new Map<string, Kept>();
  private readonly building = new Map<string, Promise<boolean>>();
  private readonly described = new Map<string, Loaded>();
  /** By the folder watched: whose builds it is read in. */
  private readonly watchers = new Map<string, { watcher: FSWatcher; ids: Set<string> }>();
  private readonly lendings = new Set<Lent>();
  private watching = false;
  private looking: ReturnType<typeof setInterval> | undefined;

  constructor(home: Home) {
    this.home = home;
  }

  /** What is installed: each file, by the id its place says (one whose file cannot be used is listed broken, saying why). */
  async open(): Promise<void> {
    const authors = existsSync(this.home.installed) ? readdirSync(this.home.installed, { withFileTypes: true }).filter(entry => entry.isDirectory()) : [];
    for (const { name: author } of authors) {
      for (const file of readdirSync(join(this.home.installed, author))) {
        const kind = kindOfFile(file), id = `${author}/${file.slice(0, file.lastIndexOf('.'))}`, path = join(this.home.installed, author, file);
        if (!kind || !isAuthors(id) || this.kept.has(id)) continue;
        const one: FiledKept = { id, kind, origin: 'installed', built: null, error: null, lacks: [], read: new Map(), builtAt: null };
        try {
          one.built = await this.checked(await fromFile(new Blob([new Uint8Array(await readFile(path))])), id);
        } catch (error) {
          one.error = said(error);
        }
        one.builtAt = Date.now();
        this.kept.set(id, one);
      }
    }
  }

  /** Every claim on an id that is refused: folders lent with an id another folder lent holds. */
  refused(): Claim[] {
    return [...this.lendings].flatMap(lent => lent.claims);
  }

  private lentOne({ id, kind, folder }: Own): Kept {
    const keeping = { id, origin: 'lent' as const, folder, error: null, lacks: [], read: new Map(), builtAt: null };
    return kind === 'jackpack' ? { ...keeping, kind, jackpack: null } : { ...keeping, kind, built: null };
  }

  close(): void {
    for (const { watcher } of this.watchers.values()) watcher.close();
    this.watchers.clear();
    for (const lent of this.lendings) this.unwatchedRoots(lent);
    this.watching = false;
    clearInterval(this.looking);
    for (const held of this.described.values()) held.close();
    this.described.clear();
  }

  /** From now on each one lent is built again on every save, and what comes into or leaves a lending's folders is seen. */
  watch(): void {
    this.watching = true;
    for (const one of this.kept.values()) this.watched(one);
    this.looked();
    clearInterval(this.looking);
    this.looking = setInterval(() => this.looked(), LOOKED).unref();
  }

  /** Each one lent is built again if what it was built from was saved; each lending is scanned again. */
  private looked(): void {
    for (const one of this.kept.values()) if (one.origin === 'lent') void this.make(one, true);
    for (const lent of this.lendings) this.rescan(lent);
  }

  /** Lends the stages and lenses in these folders (as `foldersIn` finds them), until the lending ends: each is listed,
   * and built at once; while the library watches, also those that come
   * into these folders later, and those that leave them are gone. What becomes of each, `heard` is told. */
  lend(folders: string[], heard: (change: Change) => void): Lending {
    const roots = folders.map(folder => resolve(folder));
    for (const root of roots) {
      const why = notLendable(root);
      if (why) throw new Error(why);
    }
    const lent: Lent = { roots: roots.map(root => realpathSync(root)), ids: new Set(), heard, watchers: new Map(), rescanSoon: settling(() => this.rescan(lent)), refused: new Map(), claims: [], projects: new Map(), ended: false };
    this.lendings.add(lent);
    this.rescan(lent);
    return { end: () => this.ended(lent) };
  }

  /** The stages and lenses in a lending's folders now: those new are taken, those gone are given back. */
  private rescan(lent: Lent): void {
    if (lent.ended) return;
    const scans = lent.roots.map(foldersIn), found = scans.flatMap(scan => scan.found), looked = scans.flatMap(scan => scan.looked);
    const refused = new Map(scans.flatMap(scan => scan.refused).map(({ folder, error }) => [folder, error])), claims: Claim[] = [];
    // By id, the folder it is read from: the one lent already, else the first found.
    const taken = new Map<string, string>();
    for (const one of found) if (lent.ids.has(one.id) && this.kept.get(one.id)?.folder === one.folder) taken.set(one.id, one.folder);
    for (const id of lent.ids) if (!taken.has(id)) this.givenBack(lent, id);
    // Those taken now are built now: none is built again for what changed in its project.
    const fresh = new Set<string>();
    for (const own of found) {
      const { id, kind, folder } = own;
      if (taken.get(id) === folder && lent.ids.has(id)) continue;
      const before = this.kept.get(id), there = taken.get(id) ?? (before && before.folder !== folder && [...this.lendings].some(other => other.ids.has(id)) ? before.folder : undefined);
      if (there) {
        const error = `${id} is in ${there} already, and in ${folder}: ${CALLED[kind]}.`;
        refused.set(folder, error);
        claims.push({ id, from: 'lent', folder, error });
        continue;
      }
      taken.set(id, folder);
      lent.ids.add(id);
      fresh.add(id);
      if (before?.folder === folder) {
        void this.make(before, true).then(made => made || this.told(before, [lent]));
        continue;
      }
      const one = this.lentOne(own);
      this.kept.set(id, one);
      void this.make(one);
    }
    for (const [folder, error] of refused) if (lent.refused.get(folder) !== error) lent.heard({ folder, state: 'refused', error });
    lent.refused = refused;
    lent.claims = claims;
    const projects = this.projectsLooked(lent, fresh);
    if (this.watching) this.watchedRoots(lent, [...looked, ...projects.flatMap(project => [project, join(project, 'node_modules'), join(project, ADDED)]).filter(folder => existsSync(folder))]);
  }

  /** Each project of a lending's folders, told when first looked at and whenever what is said of it changes
   * (`ProjectSaid`); whenever it is installed again, what is lent in it is built again, as the packages it is built from
   * changed: but for `fresh`, built as they were taken. The projects. */
  private projectsLooked(lent: Lent, fresh: ReadonlySet<string>): string[] {
    const projects = [...new Set(lent.roots.flatMap(root => {
      try {
        return [projectOf(root)];
      } catch {
        return [];
      }
    }))];
    for (const project of projects) {
      const before = lent.projects.get(project), now: ProjectLooked = {
        installed: isInstalled(project), at: installedAt(project),
        read: `${savedAt(join(project, 'package.json'))}\0${stampOf(join(project, ADDED))}`, said: before?.said ?? '', asked: before?.asked ?? 0,
      };
      lent.projects.set(project, now);
      const moved = !!before && (now.installed !== before.installed || now.at !== before.at);
      if (moved) for (const one of this.lentIn(lent, project)) if (!fresh.has(one.id)) void this.make(one);
      if (!before || moved || now.read !== before.read) void this.toldProject(lent, project, now);
    }
    return projects;
  }

  /** What a lending holds of a project. */
  private lentIn(lent: Lent, project: string): Kept[] {
    return [...lent.ids].flatMap(id => this.kept.get(id) ?? []).filter(one => one.folder && (one.folder === project || one.folder.startsWith(project + sep)));
  }

  /** What is said of a project, if it changed since it was last said, unless it was looked at again since: at once as if
   * it were not behind, which takes npm and the platform to say, and again if it is. */
  private async toldProject(lent: Lent, project: string, looked: ProjectLooked): Promise<void> {
    const asked = ++looked.asked;
    let uses: Used[], missing: string[];
    try {
      ({ missing } = broughtIn(project));
      uses = await usesOf(project, new Set(writtenIn(project).found.map(one => one.id)));
    } catch {
      // Its package.json is no JSON while it is saved: the next save is read.
      return;
    }
    const tell = (behind: boolean) => {
      const said: ProjectSaid = { project, installed: looked.installed, behind, missing, uses };
      const line = JSON.stringify(said), now = lent.projects.get(project);
      if (lent.ended || now?.asked !== asked || now.said === line) return;
      now.said = line;
      lent.heard(said);
    };
    tell(false);
    // What cannot be compared, as npm or the platform cannot be asked, is not behind: installing says why.
    if (looked.installed && await behindIn(project).catch(() => false)) tell(true);
  }

  /** A lent one goes back: unless another lending holds it, it leaves the list. */
  private givenBack(lent: Lent, id: string): void {
    lent.ids.delete(id);
    const one = this.kept.get(id);
    if (!one || [...this.lendings].some(other => other.ids.has(id))) return;
    this.unwatched(one);
    this.kept.delete(id);
    if (one.kind !== 'jackpack') this.dropped(one.built);
    lent.heard({ id, state: 'gone', error: null });
  }

  private ended(lent: Lent): void {
    if (lent.ended) return;
    lent.ended = true;
    this.unwatchedRoots(lent);
    this.lendings.delete(lent);
    for (const id of [...lent.ids]) this.givenBack(lent, id);
  }

  /** Each folder a lending's folders were looked in is watched, for stages and lenses that come or go; a watcher that
   * is there already stays, so that no save is missed while it would be made again. */
  private watchedRoots(lent: Lent, looked: string[]): void {
    const wanted = new Set(looked);
    for (const [folder, watcher] of lent.watchers) {
      if (wanted.has(folder)) continue;
      watcher.close();
      lent.watchers.delete(folder);
    }
    for (const folder of wanted) {
      if (lent.watchers.has(folder)) continue;
      try {
        lent.watchers.set(folder, watch(folder, lent.rescanSoon).on('error', lent.rescanSoon));
      } catch {
        lent.rescanSoon();
      }
    }
  }

  private unwatchedRoots(lent: Lent): void {
    for (const watcher of lent.watchers.values()) watcher.close();
    lent.watchers.clear();
  }

  ids(): string[] {
    return [...this.kept.keys()];
  }

  /** Once the build that runs, if any, is done. */
  async get(id: string): Promise<Kept | undefined> {
    await this.building.get(id);
    return this.kept.get(id);
  }

  async all(): Promise<Kept[]> {
    await Promise.all([...this.kept.keys()].map(id => this.get(id)));
    return [...this.kept.values()];
  }

  about(one: FiledKept): FiledAbout;
  about(one: Kept): KeptAbout;
  about(one: Kept): KeptAbout {
    const listed: Listed = {
      id: one.id, origin: one.origin, ...one.folder && { folder: one.folder }, state: one.error ? 'broken' : 'built', error: one.error, ...one.lacks.length && { lacks: one.lacks }, builtAt: one.builtAt,
    };
    if (one.kind === 'jackpack') {
      const held = one.jackpack;
      return { ...listed, kind: 'jackpack', ...held && { version: held.version, card: listedCard(held.card), traits: held.traits } };
    }
    const manifest = one.built?.manifest;
    return {
      ...listed, kind: one.kind,
      ...manifest && {
        version: manifest.version, card: listedCard(one.built!.card), build: buildOf(one.built!), sdk: manifest.sdk, newerSdk: older(manifest.sdk, this.sdk),
        packs: manifest.packs, traits: manifest.traits, ...manifest.lens && { uses: manifest.lens.uses, makes: manifest.lens.makes },
      },
    };
  }

  /** In the order they run: every maker of a kind before every lens that uses it. */
  async lenses(): Promise<LensKept[]> {
    return inOrder((await this.all()).flatMap(one => (one.kind === 'lens' && one.built?.manifest.lens
      ? [{ id: one.id, card: one.built.card, ...one.built.manifest.lens, origin: one.origin, build: buildOf(one.built) }] : [])));
  }

  async lens(id: string): Promise<LensKept | undefined> {
    return (await this.lenses()).find(lens => lens.id === id);
  }

  private async built(id: string): Promise<Built> {
    const one = await this.get(id);
    if (!one || one.kind === 'jackpack') throw new Error(`There is no "${id}".`);
    if (!one.built) throw new Error(`${id} does not build: ${one.error ?? 'nobody knows why.'}`);
    return one.built;
  }

  /** In a sandbox of its own: whoever asked closes it. */
  async loaded(id: string): Promise<Loaded> {
    return loaded(await this.built(id));
  }

  /** Asks a stage's or a lens's own code something that changes nothing, like its roles with some settings. */
  async asked<Told>(id: string, what: (held: Loaded) => Told): Promise<Told> {
    const built = await this.built(id), build = buildOf(built);
    const held = this.described.get(build) ?? loaded(built);
    this.described.set(build, held);
    try {
      return what(held);
    } catch (error) {
      this.described.delete(build);
      held.close();
      throw error;
    }
  }

  /** `kind`: what the file is to be. */
  async install(file: Blob, kind: Kind): Promise<FiledKept> {
    const built = await fromFile(file), id = built.manifest.id, before = this.kept.get(id);
    if (kindOf(built.manifest) !== kind) throw new Error(`This is no ${WORDS[kind].one}: a ${WORDS[kind].one}'s file ends in ${KINDS[kind].extension}.`);
    if (!isAuthors(id)) throw new Error(NOT_BUILT);
    if (before?.origin === 'lent') throw new Error(`${id} is lent from ${before.folder}: install it when that ends.`);
    const one: FiledKept = { id, kind, origin: 'installed', built: await this.checked(built, id), error: null, lacks: [], read: new Map(), builtAt: Date.now() };
    const circle = this.circleWith(id, one.built!);
    if (circle) throw new Error(circle);
    writeWhole(this.fileOf(one), Buffer.from(await (await toFile(one.built!)).arrayBuffer()));
    if (before && this.fileOf(before) !== this.fileOf(one)) rmSync(this.fileOf(before), { force: true });
    this.kept.set(id, one);
    this.dropped(before?.built);
    return one;
  }

  /** Takes an installed one out. One lent goes when its lending ends. */
  remove(id: string): void {
    const one = this.kept.get(id);
    if (!one) throw new Error(`There is no "${id}".`);
    if (one.origin === 'lent') throw new Error(`${id} is lent from ${one.folder}: it goes when that ends.`);
    this.kept.delete(id);
    this.dropped(one.built);
    rmSync(this.fileOf(one), { force: true });
  }

  /** The card of one that has built, if it has. */
  async card(id: string): Promise<Card | null> {
    const one = await this.get(id);
    return (one?.kind === 'jackpack' ? one.jackpack?.card : one?.built?.card) ?? null;
  }

  /** As a file. `as`: the id and version a stage or a lens is published under, only of one lent: one installed or brought
   * is published by its author, from their own project. A JackPack, always lent, keeps its own name (`OWN_NAME`). */
  async shared(id: string, as?: SharedAs): Promise<{ name: string; file: Buffer }> {
    const one = await this.get(id);
    if (one?.kind === 'jackpack') {
      if (as?.id && as.id !== id) throw new Error(OWN_NAME);
      return packedJackPack(one.folder, as?.version);
    }
    if (as && one?.origin !== 'lent') throw new Error(`${id} is not written on this computer: only a stage or a lens lent from a project is published.`);
    return shared(await this.built(id), as);
  }

  private fileOf(one: { id: string; kind: Kind }): string {
    return `${join(this.home.installed, ...one.id.split('/'))}${KINDS[one.kind].extension}`;
  }

  /** A build no longer kept: what was asked of it is closed, unless another kept one is of the same build. */
  private dropped(gone: Built | null | undefined): void {
    const build = gone && buildOf(gone);
    if (!build || [...this.kept.values()].some(other => other.kind !== 'jackpack' && other.built && buildOf(other.built) === build)) return;
    this.described.get(build)?.close();
    this.described.delete(build);
  }

  /** Why the lenses here cannot run with this build as `id`, in a sentence: a circle of what they use and make; null if they can. */
  private circleWith(id: string, built: Built): string | null {
    const lensOf = (one: string, { manifest }: Built) => manifest.lens && { id: one, ...manifest.lens };
    const others = [...this.kept.values()].flatMap(one => (one.id !== id && one.kind === 'lens' && one.built ? [lensOf(one.id, one.built)!] : []));
    const own = lensOf(id, built);
    return own ? circleProblem([...others, own]) : null;
  }

  private async checked(built: Built, id: string): Promise<Built> {
    const { manifest } = built;
    if (manifest.id !== id) throw new Error(`This file holds ${String(manifest.id)}, not ${id}.`);
    const held = loaded(built);
    try {
      if (holdsNothing(held)) throw new Error(NOT_BUILT);
      const { card, ...made } = manifestOf(held, { id, version: manifest.version, sdk: manifest.sdk, packs: manifest.packs });
      return { ...built, ...made, card: cardIn({ ...card, cover: built.card.cover, licenseText: built.card.licenseText }) };
    } finally {
      held.close();
    }
  }

  /** The folders a lent one is built from: its own, then those of the packages its last build read. */
  private sourcesOf(one: Kept): string[] {
    return [...new Set([one.folder!, ...one.read.keys()])];
  }

  /** Whether a file a lent one is built from was saved, came or went since its last build read it. */
  private saved(one: Kept): boolean {
    return this.sourcesOf(one).some(folder => one.read.get(folder) !== stampOf(folder));
  }

  /** A lent one, built from its folder once the build that runs is done; whether it was. `ifSaved`: only if what it is
   * built from was saved since its last build. While the library watches, what was saved during a build is built after it. */
  private make(one: Kept, ifSaved = false): Promise<boolean> {
    const own = (this.building.get(one.id) ?? Promise.resolve()).then(async () => {
      if (ifSaved && !this.saved(one)) return false;
      const before = one.kind === 'jackpack' ? null : one.built, read = new Map(this.sourcesOf(one).map(folder => [folder, stampOf(folder)]));
      try {
        if (!one.folder || !existsSync(one.folder)) throw new Error(`Its folder ${one.folder ?? ''} is not there any more.`);
        const from = new Set<string>();
        if (one.kind === 'jackpack') one.jackpack = await jackpackAt(one.folder, from);
        else {
          const next = await built({ folder: one.folder, id: one.id, version: before?.manifest.version ?? 1, from }), circle = this.circleWith(one.id, next);
          if (circle) throw new Error(circle);
          one.built = next;
        }
        one.error = null;
        one.lacks = [];
        for (const folder of read.keys()) if (folder !== one.folder && !from.has(folder)) read.delete(folder);
        for (const folder of from) if (!read.has(folder)) read.set(folder, stampOf(folder));
      } catch (error) {
        one.error = said(error);
        one.lacks = error instanceof Lacking ? error.lacks : [];
      }
      one.read = read;
      one.builtAt = Date.now();
      if (one.kind !== 'jackpack' && one.built !== before) this.dropped(before);
      if (this.kept.get(one.id) !== one) return true;
      if (this.watching) {
        this.watched(one);
        void this.make(one, true);
      }
      this.told(one, this.lendings);
      return true;
    });
    this.building.set(one.id, own);
    return own;
  }

  /** What became of a lent one, told to those of these lendings that hold it. */
  private told(one: Kept, lendings: Iterable<Lent>): void {
    if (this.kept.get(one.id) !== one) return;
    const { state, error, builtAt } = this.about(one);
    for (const lent of lendings) if (lent.ids.has(one.id)) lent.heard({ id: one.id, state, error, builtAt });
  }

  /** A lent one is built again when its folder, or a package it was built from, is saved. A watcher that is there
   * already stays, so that no save is missed while it would be made again. */
  private watched(one: Kept): void {
    if (one.origin !== 'lent') return;
    const wanted = new Set(this.sourcesOf(one).filter(folder => existsSync(folder)));
    for (const [folder, { watcher, ids }] of this.watchers) {
      if (wanted.has(folder) || !ids.delete(one.id) || ids.size) continue;
      watcher.close();
      this.watchers.delete(folder);
    }
    for (const folder of wanted) {
      const found = this.watchers.get(folder);
      if (found) {
        found.ids.add(one.id);
        continue;
      }
      const ids = new Set([one.id]);
      const saved = settling(() => {
        for (const id of ids) {
          const kept = this.kept.get(id);
          if (kept) void this.make(kept, true);
        }
      });
      this.watchers.set(folder, { watcher: watch(folder, { recursive: true }, saved).on('error', saved), ids });
    }
  }

  private unwatched(one: Kept): void {
    for (const [folder, { watcher, ids }] of this.watchers) {
      if (!ids.delete(one.id) || ids.size) continue;
      watcher.close();
      this.watchers.delete(folder);
    }
  }
}
