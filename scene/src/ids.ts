// How stages and lenses are called: by the id of their file, `author/name`.

const WORD = '[a-z0-9-]+';

export const ID = new RegExp(`^${WORD}/${WORD}$`);

/** Who makes a layer: a lens, by its id, or the recorder, by a word of its own (the review). */
export const MAKER = new RegExp(`^(?:${WORD}/)?${WORD}$`);

/** What a stage is called in its id: `orchard` of `jacklings/orchard`. */
export const nameOf = (id: string): string => id.slice(id.lastIndexOf('/') + 1);

/** A text as a word of an id: small letters, digits and hyphens. */
export const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Throws unless a stage or a lens can be called so. */
export function asId(id: string): string {
  if (!ID.test(id)) throw new Error(`An id is author/name, in small letters, digits and hyphens: "${id}" is not.`);
  return id;
}
