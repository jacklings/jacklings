// The entry `@jacklings/player/shared`: the files people share besides scenes, without the player, for a server
// that takes them: a stage's or a lens's file and what its manifest says (and whether two are the same but for
// their version, as publishing asks), a JackPack's list of traits, the card each carries, and all that a file carries. It reads them; nothing here runs one. Also the words for them, and Jacklings' own icons as data.

export { API, BUILT_IN_PACK, NAMES, JACKPACK_EXTENSION, KINDS, KIND_NAMES, SHELF_NAMES, WORDS, kindOfFile, NO_JACKPACK, NOT_BUILT, LOCAL, authorProblem, isId, buildOf, sameFileButVersion, jackpackOf, ofOthers, ownRisk, TRAIT_KINDS, kindOf, toFile, fromFile, carriedIn, CARRIED, POINTS, textOf, usualParams, versionSaid,
  type Built, type Carried, type Card, type CardText, type Kind, type Word, type Named, type Shelf, type Manifest, type StageAbout, type StageText, type JackPack,
  type Setting, type Settings, type Role, type Minutes, type Params, type Actor, type Briefing, type Problem,
  type PackRef, type TraitAbout, type TraitKind, type TraitRef } from '@jacklings/host';
export { GLYPHS, type Glyph, type IconNode } from './glyphs.ts';
