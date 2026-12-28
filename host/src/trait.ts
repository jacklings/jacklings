// Traits as the host reads them: what a JackPack exports and a stage picks, each made by its maker, and
// the package each is of, found by the packages a stage or a JackPack imports.

export const TRAIT_KINDS = ['verb', 'thing', 'shape', 'effect', 'sight', 'phase'] as const;
export type TraitKind = typeof TRAIT_KINDS[number];

/** What a trait is, whatever its options: its kind, its name and what it is for. A JackPack lists its traits so. */
export interface TraitAbout { kind: TraitKind; name: string; about: string }

/** One piece of a stage, made by its maker: and the traits it brings, made, or by their makers as they usually are. */
export interface Trait extends TraitAbout {
  maker: TraitMaker;
  brings: readonly (Trait | TraitMaker)[];
}

/** What a JackPack exports for each trait: called with its options it makes the trait. */
export type TraitMaker = ((...options: never[]) => Trait) & TraitAbout;

/** A trait a stage has, as its maker says it, and the npm name of the package its maker is of: `BUILT_IN_PACK` for the SDK's own, without one the stage's own. */
export interface TraitRef extends TraitAbout { pack?: string }

/** A JackPack it is built with: its npm name, and its version as it was built with it. */
export interface PackRef { name: string; version: number }

/** A stage has one trait of a kind and a name. */
export const traitKey = ({ kind, name }: Pick<TraitAbout, 'kind' | 'name'>): string => `${kind} ${name}`;

/** The npm scope of every package of Jacklings: the SDK's and our JackPacks. */
export const SCOPE = '@jacklings';
/** The packages of the SDK: what of Jacklings a stage or a lens can import. They share one version; none is a JackPack. */
export const SDK_PACKAGES = ['stage', 'lens', 'looks'].map(name => `${SCOPE}/${name}`);
/** The package of the SDK's own traits, `wait` and the like: their `pack`. */
export const BUILT_IN_PACK = `${SCOPE}/stage`;
/** The module of that package that exports them: a stage that imports the package is handed this module of it, and nothing else. */
export const BUILT_IN_MODULE = `${BUILT_IN_PACK}/builtin`;

/** A module a stage, a lens or a JackPack imports, by the npm name of its package. */
export type Module = [pack: string, exports: Record<string, unknown>];

export const isMaker = (value: unknown): value is TraitMaker =>
  typeof value === 'function' && (TRAIT_KINDS as readonly unknown[]).includes((value as Partial<TraitMaker>).kind);

const makersOf = (exports: Record<string, unknown>): TraitMaker[] => Object.values(exports).filter(isMaker);

/** The package of each maker: the one that exports it, else that of the trait that brings it, in the order the traits are: those picked first. */
export function packsOf(traits: readonly Trait[], modules: readonly Module[]): Map<TraitMaker, string> {
  const packs = new Map<TraitMaker, string>();
  for (const [pack, exports] of [...modules].sort(([one], [other]) => (one < other ? -1 : one > other ? 1 : 0)))
    for (const maker of makersOf(exports)) if (!packs.has(maker)) packs.set(maker, pack);
  for (const one of traits) {
    const pack = packs.get(one.maker);
    if (pack === undefined) continue;
    for (const brought of one.brings) {
      const maker = isMaker(brought) ? brought : brought.maker;
      if (!packs.has(maker)) packs.set(maker, pack);
    }
  }
  return packs;
}

const order = (one: TraitRef, other: TraitRef): number =>
  TRAIT_KINDS.indexOf(one.kind) - TRAIT_KINDS.indexOf(other.kind) || (one.name < other.name ? -1 : one.name > other.name ? 1 : 0);

/** The traits of a stage, each with its package, by kind and name. */
export const refsOf = (traits: readonly Trait[], modules: readonly Module[]): TraitRef[] => {
  const packs = packsOf(traits, modules);
  return traits.map(({ kind, name, about, maker }): TraitRef => {
    const pack = packs.get(maker);
    return { kind, name, about, ...pack !== undefined && { pack } };
  }).sort(order);
};

/** The traits a JackPack lists: those it exports that no package it imports exports, by kind and name, as their makers say. Throws for two of one kind and name. */
export function listedOf(exports: Record<string, unknown>, modules: readonly Module[]): TraitAbout[] {
  const others = new Set(modules.flatMap(([, imported]) => makersOf(imported)));
  const listed = [...new Set(makersOf(exports))].filter(maker => !others.has(maker)).map(({ kind, name, about }): TraitAbout => ({ kind, name, about })).sort(order);
  const twice = listed.find((one, at) => at && !order(one, listed[at - 1]!));
  if (twice) throw new Error(`Two traits are the ${twice.kind} "${twice.name}".`);
  return listed;
}
