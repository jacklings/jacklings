// What is said before a stage, a lens or a JackPack somebody else made is taken: the one sentence for the app and the
// command. Those of Jacklings are not asked about.

import { WORDS, type Shelf } from './built.ts';
import { SCOPE } from './trait.ts';

/** What it does here: a stage and a lens stay in the sandbox; a JackPack is code of whoever builds with it. */
const RUNS: Record<Shelf, string> = {
  stage: 'it runs on this computer',
  lens: 'it runs on this computer',
  jackpack: 'when you test or build with it, it runs on this computer with all your rights, as any program does',
};

/** The author of an id: its first part, without the @ of a JackPack's scope. */
export const authorOf = (id: string): string => id.split('/')[0]!.replace(/^@/, '');

/** Those of these whose author is neither Jacklings nor the person themselves (`own`, their name, if they have one). */
export const ofOthers = (ids: readonly string[], own: string | null | undefined): string[] =>
  ids.filter(id => ![SCOPE.slice(1), own].includes(authorOf(id)));

export const ownRisk = (shelf: Shelf, id: string): string =>
  `${id} is a ${WORDS[shelf].one} by ${authorOf(id)}. Nobody has checked it, and ${RUNS[shelf]}: take it if you trust ${authorOf(id)}.`;
