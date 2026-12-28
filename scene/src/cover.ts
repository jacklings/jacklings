// A cover: a JPEG of at most COVER_BYTES, as a data URL where a file carries it. A scene has one, and so has the card of a
// stage, a lens or a JackPack.

/** The file of a cover: of a scene, and in the folder of a stage, a lens or a JackPack. */
export const COVER = 'cover.jpg';
export const COVER_BYTES = 2_000_000;
const JPEG = 'data:image/jpeg;base64,';

export const isCover = (bytes: Uint8Array): boolean => bytes.length <= COVER_BYTES && bytes[0] === 0xff && bytes[1] === 0xd8;

const base64 = (bytes: Uint8Array): string => {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
};

/** As a data URL; null if it is no cover. */
export const coverOf = (bytes: Uint8Array): string | null => (isCover(bytes) ? `${JPEG}${base64(bytes)}` : null);

/** Its bytes; null if it is no cover. */
export function coverBytes(url: unknown): Uint8Array | null {
  if (typeof url !== 'string' || !url.startsWith(JPEG)) return null;
  try {
    const bytes = Uint8Array.from(atob(url.slice(JPEG.length)), letter => letter.charCodeAt(0));
    return isCover(bytes) ? bytes : null;
  } catch {
    return null;
  }
}
