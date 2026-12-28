// The scenes of this computer: each a folder in the home that is its bundle unpacked, one file per
// field (its format too: one of an older format is brought up to date when the scenes are opened), and beside
// it what never leaves this computer: the lens queue (work.json) and the log. A folder is there whole or not at
// all. One whose files are damaged, or of a format this recorder does not know, is listed as that, and not read.

import { appendFileSync, closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { clearLeft, folderWhole, SCENE_ID, writeWhole, type Answered, type Hearing, type LensResult, type Scene } from '@jacklings/engine';
import { COVER, OLDEST, REVIEW, checkedBundle, reviewed, coverBytes, coverOf, EMPTY_STAGE, EXTENSION, FORMAT, pack, recordHash, recordIn, unpack, type About, type Bundle, type Edition, type Member, type StageShown, layerChecked, filmLayers, filmSeconds, MAKER, MOST_TEASER, MOST_TITLE, sceneTitle, mindUsageOf, added, NO_USAGE, slug, type Layer, type LensRun, type MindUsage, type Usage } from '@jacklings/scene';
import { checkedLooks, type Looks } from '@jacklings/looks';
import { lengthOf, type Line, type Start } from '@jacklings/record';
import { readJson, writeJson, type Home } from './home.ts';

/** The lenses still to run on a scene, the first being made now, and the answers it has so far. */
export interface Work { queue: LensRun[]; kept: Answered[] }

/** The maker at work, a lens or the review, by its id and title, and the AI that runs it. */
export interface Working { lens: string; title: string; model?: string; done?: number; doing?: string }

/** A maker that made nothing of a scene when it last ran on it, and why, in words safe to share: what broke is in the scene's log. */
export interface Failed { lens: string; title: string; why: string; at: number }

/** Why a lens that ran made nothing, when it did not break: what it made showed nothing. */
export const SHOWED_NOTHING = 'What it made shows nothing.';

/** What stays on this computer of how a layer was made. */
export type Making = Omit<LensResult, 'layer'>;

/** A scene as the list of scenes shows it. `stage`: the file it was recorded with, where it is known, and the stage's name, as its record's start says it, and title. */
export interface Listed extends Omit<About, 'stage'> {
  began: number;
  seconds: number;
  stage: Partial<Edition> & { name: string; title: string };
  models: string[];
  /** What its jacklings' minds used, summed by model. */
  tokens: Record<string, Usage>;
  /** Cut down to what names it. */
  layers: Layer[];
  working: Working | null;
  /** When it was set, ms. */
  cover: number | null;
  /** Whether it is reviewed (scene `reviewed`), the review is coming (in its work, or running), or neither. */
  review: 'done' | 'coming' | 'none';
  film?: { seconds: number };
}

/** A scene kept here that is not read, as the list of scenes shows it: `damaged`, its files are not as they were
 *  written; `unknown`, of a format this recorder does not know, one to come above all. `error`: why, for people. */
export interface Unread { id: string; state: 'damaged' | 'unknown'; error: string }

export const IMPORT_BYTES = 200_000_000;

const mtime = (file: string): number => Math.round(statSync(file).mtimeMs);

const asLines = (lines: readonly Line[]): string => lines.map(line => `${JSON.stringify(line)}\n`).join('');

/** With its end, if it has one. */
function firstLine(file: string): string {
  const handle = openSync(file, 'r'), chunk = Buffer.alloc(65_536), parts: Buffer[] = [];
  try {
    for (let read; (read = readSync(handle, chunk)) > 0;) {
      const end = chunk.subarray(0, read).indexOf(10);
      parts.push(Buffer.from(chunk.subarray(0, end < 0 ? read : end + 1)));
      if (end >= 0) break;
    }
  } finally {
    closeSync(handle);
  }
  return Buffer.concat(parts).toString('utf8');
}

/** The end of a file, with its last line that has an end, and what comes after it. */
function lastLines(file: string): string {
  const handle = openSync(file, 'r'), size = statSync(file).size, chunk = Buffer.alloc(65_536);
  let tail = Buffer.alloc(0);
  try {
    for (let end = size; end > 0;) {
      const from = Math.max(0, end - chunk.length), read = readSync(handle, chunk, 0, end - from, from);
      tail = Buffer.concat([chunk.subarray(0, read), tail]);
      end = from;
      const ends = tail.lastIndexOf(10), before = ends > 0 ? tail.lastIndexOf(10, ends - 1) : -1;
      if (before >= 0 || end === 0) return tail.toString('utf8', before + 1);
    }
  } finally {
    closeSync(handle);
  }
  return '';
}

/** Where a folder keeps the layer a lens made. */
const layerIn = (folder: string, lens: string): string => `${join(folder, 'layers', ...lens.split('/'))}.json`;

const inShort = ({ data: _, shows: { words, film }, ...layer }: Layer): Layer =>
  ({ ...layer, shows: { ...words && { words }, ...film && { film: { ...film.title && { title: film.title }, shots: film.shots.slice(0, 1) } } } });

/** The film a scene's layers show: of those that show one, the last made. */
export const filmLayer = (layers: readonly Layer[]): Layer | undefined => filmLayers(layers).at(-1);

export class Scenes {
  /** The scenes of this process, until all that follows their end is done. */
  readonly going = new Map<string, Scene>();
  readonly working = new Map<string, Working>();
  private readonly home: Home;

  /** Those kept here that are not read, as found when the scenes were opened, or since. */
  private readonly unread = new Map<string, Unread>();

  constructor(home: Home) {
    this.home = home;
    clearLeft(home.scenes);
    for (const id of this.ids()) {
      this.upgrade(id);
      this.listed(id);
    }
  }

  private upgrade(id: string): void {
    try {
      const format = this.read<unknown>(id, 'format.json');
      if (format === FORMAT) return;
      if (typeof format !== 'number') throw this.damaged(id, 'its format.json is missing');
      if (format > FORMAT || format < OLDEST) return void this.notRead(id, 'unknown', `Scene ${id} was kept in format ${format}: this recorder reads formats ${OLDEST} to ${FORMAT}.`);
      try {
        const bundle = checkedBundle({ format, about: this.about(id), jacklings: this.jacklings(id), stage: this.stage(id), looks: this.read(id, 'looks.json'),
                                       record: this.record(id), layers: this.layers(id), usage: this.usage(id), cover: null });
        folderWhole(this.folder(id), folder => {
          cpSync(this.folder(id), folder, { recursive: true, preserveTimestamps: true });
          rmSync(join(folder, 'layers'), { recursive: true, force: true });
          this.write(folder, bundle);
        });
      } catch (error) {
        this.notRead(id, 'damaged', `Scene ${id} was kept in format ${format}: ${(error as Error).message}`);
      }
    } catch {}
  }

  private notRead(id: string, state: Unread['state'], error: string): Error {
    if (!this.unread.has(id)) this.unread.set(id, { id, state, error });
    return new Error(this.unread.get(id)!.error);
  }

  private damaged(id: string, what: string): Error {
    return this.notRead(id, 'damaged', `Scene ${id} is damaged: ${what}.`);
  }

  /** What a file of a scene holds; null where there is none. One that cannot be read makes the scene a damaged one. */
  private read<Held>(id: string, path: string, held: (text: string) => Held = JSON.parse): Held | null {
    const file = this.file(id, path);
    if (!existsSync(file)) return null;
    try {
      return held(readFileSync(file, 'utf8'));
    } catch {
      throw this.damaged(id, `its ${path} cannot be read`);
    }
  }

  /** What only this computer keeps beside a scene: one that cannot be read is as good as none, and the scene is whole. */
  private beside<Held>(file: string): Held | null {
    try { return readJson<Held>(file); } catch { return null; }
  }

  /** Into a folder, all of a scene but its cover. */
  private write(folder: string, bundle: Bundle): void {
    writeWhole(join(folder, 'record.jsonl'), asLines(bundle.record));
    for (const part of ['jacklings', 'stage', 'looks', 'usage', 'about'] as const) writeJson(join(folder, `${part}.json`), bundle[part]);
    for (const layer of bundle.layers) if (MAKER.test(layer.lens)) writeJson(layerIn(folder, layer.lens), layer);
    writeJson(join(folder, 'format.json'), FORMAT);
  }

  folder(id: string): string {
    return join(this.home.scenes, id);
  }

  private file(id: string, ...path: string[]): string {
    return join(this.home.scenes, id, ...path);
  }

  private kept(id: string | undefined): id is string {
    return SCENE_ID.test(id ?? '') && existsSync(this.folder(id!));
  }

  /** Every scene kept here, those not read too. */
  kepts(): string[] {
    return (existsSync(this.home.scenes) ? readdirSync(this.home.scenes) : []).filter(id => this.kept(id));
  }

  /** The scenes it reads. */
  ids(): string[] {
    return this.kepts().filter(id => this.known(id));
  }

  known(id: string | undefined): id is string {
    return this.kept(id) && !this.unread.has(id);
  }

  /** Why a scene kept here is not read. Null for one it reads, or none kept. */
  refused(id: string | undefined): string | null {
    return this.kept(id) ? this.unread.get(id)?.error ?? null : null;
  }

  running(id: string): boolean {
    const scene = this.going.get(id);
    return !!scene && !scene.ended;
  }

  taken(id: string): boolean {
    return this.going.has(id) || existsSync(this.folder(id));
  }

  keep(scene: Scene, stage: StageShown, looks: Looks): void {
    const id = scene.id;
    folderWhole(this.folder(id), folder => {
      writeJson(join(folder, 'format.json'), FORMAT);
      writeJson(join(folder, 'about.json'), { ...scene.about(), state: 'recording' } satisfies About);
      writeJson(join(folder, 'stage.json'), stage);
      writeJson(join(folder, 'looks.json'), looks);
    });
    this.going.set(id, scene);
    scene.listeners.push({
      line: line => appendFileSync(this.file(id, 'record.jsonl'), asLines([line])),
      changed: what => (what === 'about' ? this.setAbout(id, scene.about()) : writeJson(this.file(id, 'jacklings.json'), scene.jacklings)),
      used: () => this.keepUsage(scene),
      compacted: () => this.keepUsage(scene),
    });
  }

  /** What it cost stays out of the scene's folder: only tokens go along with its file. */
  private keepUsage(scene: Scene): void {
    writeJson(this.file(scene.id, 'usage.json'), Object.fromEntries(Object.entries(scene.usage).map(([who, used]) => [who, mindUsageOf(used, scene.lines.length)])));
  }

  hearing(id: string): Hearing {
    mkdirSync(this.file(id, 'log'), { recursive: true });
    return {
      transcript: line => appendFileSync(this.file(id, 'log', 'transcript.jsonl'), line),
      trouble: text => this.trouble(id, text),
    };
  }

  /** What broke, in this computer's own words: for the scene's log only. */
  trouble(id: string, text: string): void {
    mkdirSync(this.file(id, 'log'), { recursive: true });
    appendFileSync(this.file(id, 'log', 'errors.txt'), text);
  }

  about(id: string): About | null {
    return this.read<About>(id, 'about.json');
  }

  setAbout(id: string, change: Partial<About>): void {
    writeJson(this.file(id, 'about.json'), { ...this.about(id)!, ...change });
  }

  jacklings(id: string): Member[] {
    return this.read<Member[]>(id, 'jacklings.json') ?? [];
  }

  record(id: string, from = 0): Line[] {
    return (this.read(id, 'record.jsonl', recordIn) ?? []).slice(from);
  }

  private start(id: string): Start | null {
    return (this.part(id, firstLine)[0] ?? null) as Start | null;
  }

  /** Seconds, as far as the record goes. */
  private seconds(id: string): number {
    const last = this.part(id, lastLines).at(-1);
    return last ? lengthOf([last]) : 0;
  }

  /** The lines in a part of its record, which is not read whole. */
  private part(id: string, of: (file: string) => string): Line[] {
    const file = this.file(id, 'record.jsonl');
    if (!existsSync(file)) return [];
    try { return recordIn(of(file)); } catch { throw this.damaged(id, 'its record.jsonl cannot be read'); }
  }

  stage(id: string): StageShown {
    return this.read<StageShown>(id, 'stage.json') ?? EMPTY_STAGE;
  }

  looks(id: string): Looks {
    return checkedLooks(this.read(id, 'looks.json')).looks;
  }

  usage(id: string): Record<number, MindUsage> {
    return this.read<Record<number, MindUsage>>(id, 'usage.json') ?? {};
  }

  private layerFile(id: string, lens: string, ...under: string[]): string {
    return layerIn(join(this.folder(id), ...under), lens);
  }

  private layerFiles(id: string): string[] {
    const folder = this.file(id, 'layers');
    return existsSync(folder) ? readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.json')).map(file => join('layers', file)) : [];
  }

  /** The earliest made first: the order their lenses ran in. */
  layers(id: string): Layer[] {
    return this.layerFiles(id).flatMap(file => this.read<Layer>(id, file) ?? [])
      .sort((one, other) => one.made.at - other.made.at || (one.lens < other.lens ? -1 : 1));
  }

  makings(id: string): Record<string, Making> {
    return Object.fromEntries(this.layers(id).flatMap(layer => {
      const making = this.beside<Making>(this.layerFile(id, layer.lens, 'log'));
      return making ? [[layer.lens, making]] : [];
    }));
  }

  /** A layer that shows nothing is none: one there from before goes, and the lens made nothing. */
  keepLayer(id: string, { layer, ...making }: LensResult): void {
    if (!Object.keys(layer.shows).length) {
      this.dropLayer(id, layer.lens);
      return this.setFailed(id, { id: layer.lens, title: layer.title }, SHOWED_NOTHING);
    }
    writeJson(this.layerFile(id, layer.lens), layer);
    writeJson(this.layerFile(id, layer.lens, 'log'), making);
    this.setFailed(id, { id: layer.lens, title: layer.title }, null);
  }

  /** The makers that made nothing of it when they last ran, and why: kept until one makes a layer. */
  failed(id: string): Failed[] {
    return this.beside<Failed[]>(this.file(id, 'log', 'failed.json')) ?? [];
  }

  /** `why`: why the maker made nothing; null: it made a layer. */
  setFailed(id: string, { id: lens, title }: { id: string; title: string }, why: string | null): void {
    const failed = [...this.failed(id).filter(one => one.lens !== lens), ...why === null ? [] : [{ lens, title, why, at: Date.now() }]];
    if (failed.length) {
      mkdirSync(this.file(id, 'log'), { recursive: true });
      writeJson(this.file(id, 'log', 'failed.json'), failed);
    } else rmSync(this.file(id, 'log', 'failed.json'), { force: true });
  }

  dropLayer(id: string, lens: string): void {
    for (const file of [this.layerFile(id, lens), this.layerFile(id, lens, 'log')]) rmSync(file, { force: true });
  }

  /** A layer by hand, in the place of what this lens made: it carries the lens's title and build. Says why not, or null. */
  setLayer(id: string, { id: lens, title, build }: Pick<Layer, 'title' | 'build'> & { id: string }, shows: unknown): string | null {
    const record = this.record(id), fitting = layerChecked(shows, record, this.looks(id)).shows;
    if ((shows as { film?: unknown } | undefined)?.film !== undefined && !fitting.film) return 'That is no film of this scene: none of its takes fit.';
    if (!Object.keys(fitting).length) return 'That is no layer of this scene: nothing in it fits its record.';
    this.keepLayer(id, { layer: { lens, title, build, of: recordHash(record), made: { at: Date.now() }, shows: fitting }, dropped: 0, leftOut: [], calls: [] });
    return null;
  }

  coverFile(id: string): string | null {
    const file = this.file(id, COVER);
    return existsSync(file) ? file : null;
  }

  /** `jpeg`: a data URL, or null to take it away. Whether it was a picture. */
  setCover(id: string, jpeg: unknown): boolean {
    const data = jpeg === null ? null : coverBytes(jpeg);
    if (jpeg !== null && !data) return false;
    if (data) writeWhole(this.file(id, COVER), data);
    else rmSync(this.file(id, COVER), { force: true });
    return true;
  }

  /** Its film is newer than its cover: the film's poster is to be its cover. */
  posterWanted(id: string): boolean {
    const film = filmLayer(this.layers(id)), cover = this.coverFile(id);
    return !!film && !(cover && mtime(cover) >= mtime(this.layerFile(id, film.lens)));
  }

  tokens(id: string, jacklings: Member[]): Record<string, Usage> {
    const usage = this.usage(id), tokens: Record<string, Usage> = {};
    for (const { number, model } of jacklings) if (usage[number]) tokens[model] = added(tokens[model] ?? NO_USAGE, usage[number]);
    return tokens;
  }

  /** Every scene kept here, those not read as that. */
  all(): (Listed | Unread)[] {
    return this.kepts().map(id => this.listed(id) ?? this.unread.get(id)!);
  }

  /** Null for one that is not read, or that it finds damaged. */
  listed(id: string): Listed | null {
    if (!this.known(id)) return null;
    try {
      return this.shown(id);
    } catch {
      this.damaged(id, 'its files do not fit together');
      return null;
    }
  }

  private shown(id: string): Listed {
    const about = this.about(id);
    if (!about) throw this.damaged(id, 'its about.json is missing');
    const layers = this.layers(id), film = filmLayer(layers), jacklings = this.jacklings(id), { card: { title } } = this.stage(id), start = this.start(id), cover = this.coverFile(id);
    if (!start && !this.going.has(id)) throw this.damaged(id, 'its record is missing');
    return {
      ...about, began: start?.began ?? 0, seconds: this.seconds(id), stage: { ...about.stage, name: start?.stage ?? '', title }, models: jacklings.map(member => member.model), tokens: this.tokens(id, jacklings), layers: layers.map(inShort),
      working: this.working.get(id) ?? null, cover: cover ? mtime(cover) : null,
      review: reviewed(layers) ? 'done' : this.working.get(id)?.lens === REVIEW || this.work(id)?.queue.some(run => run.lens === REVIEW) ? 'coming' : 'none',
      ...film && { film: { seconds: Math.round(filmSeconds({ jacklings, stage: { card: { title } }, layers }, film)) } },
    };
  }

  /** With nothing of this computer in it. */
  bundle(id: string): Bundle {
    const cover = this.coverFile(id);
    return {
      format: FORMAT, about: this.about(id)!, jacklings: this.jacklings(id), stage: this.stage(id), looks: this.looks(id), record: this.record(id),
      layers: this.layers(id), usage: this.usage(id), cover: cover && coverOf(readFileSync(cover)),
    };
  }

  async packed(id: string): Promise<{ name: string; file: Buffer }> {
    const bundle = this.bundle(id), called = slug(sceneTitle(bundle.about, bundle.layers, filmLayer(bundle.layers)) ?? bundle.stage.card.title);
    return { name: `${called}-${id}${EXTENSION}`, file: Buffer.from(await (await pack(bundle)).arrayBuffer()) };
  }

  /** It is done. One that is here already stays as it is. */
  async import(file: Blob): Promise<{ id: string } | { error: string }> {
    let bundle: Bundle;
    try { bundle = await unpack(file); } catch (error) { return { error: (error as Error).message }; }
    const { id } = bundle.about, cover = bundle.cover === null ? null : coverBytes(bundle.cover);
    if (!SCENE_ID.test(id)) return { error: 'This is no scene.' };
    if (bundle.cover && !cover) return { error: 'Its cover is no picture.' };
    const refused = this.refused(id);
    if (refused) return { error: `${refused} Delete it first.` };
    if (this.taken(id)) return { id };
    folderWhole(this.folder(id), folder => {
      if (cover) writeWhole(join(folder, COVER), cover);
      this.write(folder, { ...bundle, about: { ...bundle.about, state: 'done' } });
    });
    return { id };
  }

  /** Title empty: what its layers call it again. Teaser null: its layers' again; empty: none. Says why not, or null. */
  setWords(id: string, title: unknown, teaser: unknown): string | null {
    if (typeof title !== 'string' || (teaser !== null && typeof teaser !== 'string')) return 'Send a title, and a teaser or null.';
    const named = title.trim(), told = typeof teaser === 'string' ? teaser.trim() : undefined;
    if (named.length > MOST_TITLE) return `A title has at most ${MOST_TITLE} characters.`;
    if ((told?.length ?? 0) > MOST_TEASER) return `A teaser has at most ${MOST_TEASER} characters.`;
    const { title: _, teaser: __, ...about } = this.about(id)!;
    writeJson(this.file(id, 'about.json'), { ...about, ...named && { title: named }, ...told !== undefined && { teaser: told } } satisfies About);
    return null;
  }

  work(id: string): Work | null {
    return this.beside<Work>(this.file(id, 'work.json'));
  }

  setWork(id: string, work: Work | null): void {
    if (work?.queue.length && existsSync(this.folder(id))) writeJson(this.file(id, 'work.json'), work);
    else rmSync(this.file(id, 'work.json'), { force: true });
  }

  delete(id: string): void {
    this.going.delete(id);
    this.unread.delete(id);
    rmSync(this.folder(id), { recursive: true, force: true });
  }
}
