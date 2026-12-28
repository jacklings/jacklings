// Whether two files of a shelf hold the same apart from their version, as publishing asks: then nothing is sent.

import { fromFile, sameButVersion, type Shelf } from './built.ts';
import { sameJackPackButVersion } from './jackpack.ts';

/** A file that is none of its shelf is not the same as any. */
export async function sameFileButVersion(shelf: Shelf, one: Blob, other: Blob): Promise<boolean> {
  if (shelf === 'jackpack') return sameJackPackButVersion(one, other).catch(() => false);
  const [mine, theirs] = await Promise.all([one, other].map(file => fromFile(file).catch(() => null)));
  return !!mine && !!theirs && sameButVersion(mine, theirs);
}
