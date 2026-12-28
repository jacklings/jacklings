// What a file of a shelf carries, read from the file itself, for whoever is about to publish it: each part of a stage or
// a lens, each file of a JackPack.

import { COVER, coverBytes } from '@jacklings/scene';
import { fromFile, type Shelf } from './built.ts';
import { LICENSE, licenseFile } from './card.ts';
import { jackpackOf, packageFiles } from './jackpack.ts';

/** What a part is, in plain words, in the order people read them. */
export const CARRIED = {
  code: 'the built code',
  types: 'its types',
  looks: 'its looks',
  about: 'its card and what it is made of',
  cover: 'its cover',
  licence: 'its licence',
} as const;

/** `name`: the part of a stage's or a lens's file, or the path of a JackPack's. */
export interface Carried { what: keyof typeof CARRIED; name: string; bytes: number }

const inOrder = (parts: Carried[]): Carried[] => {
  const kinds = Object.keys(CARRIED);
  return parts.sort((one, other) => kinds.indexOf(one.what) - kinds.indexOf(other.what) || (one.name < other.name ? -1 : 1));
};

const sizeOf = (value: unknown): number => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value)).length;

/** Throws if it is no file of this shelf. */
export async function carriedIn(shelf: Shelf, file: Blob): Promise<Carried[]> {
  if (shelf === 'jackpack') {
    const [, files] = await Promise.all([jackpackOf(file), packageFiles(file)]);
    const whatOf = (name: string): Carried['what'] => (name === 'package.json' ? 'about' : name === COVER ? 'cover' : name === LICENSE ? 'licence'
      : name.endsWith('.d.ts') ? 'types' : 'code');
    return inOrder([...files].map(([name, bytes]) => ({ what: whatOf(name), name, bytes: bytes.length })));
  }
  const { rules, manifest, looks, preview, card: { cover, license, licenseText, ...card } } = await fromFile(file);
  return inOrder([
    { what: 'code', name: 'rules', bytes: sizeOf(rules) },
    { what: 'about', name: 'manifest', bytes: sizeOf(manifest) }, { what: 'about', name: 'card', bytes: sizeOf(card) },
    ...looks ? [{ what: 'looks', name: 'looks', bytes: sizeOf(looks) } as const] : [],
    ...preview ? [{ what: 'looks', name: 'preview', bytes: sizeOf(preview) } as const] : [],
    ...cover ? [{ what: 'cover', name: COVER, bytes: coverBytes(cover)!.length } as const] : [],
    ...license && licenseText ? [{ what: 'licence', name: licenseFile(license)!, bytes: sizeOf(licenseText) } as const] : [],
  ]);
}
