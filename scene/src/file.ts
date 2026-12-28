// The `.jacky` scene file (`<name>-<id>.jacky`): gzipped JSON Lines. The first line is the scene
// without its record, each line after it one line of the record. Files are not trusted: unpacking keeps to limits.
// A record is read up to its last whole line: one cut off, as by a crash while it was written, plays up to there.

import { NO_SCENE, type Bundle } from './bundle.ts';
import { checkedBundle } from './checked.ts';
import type { Line } from '@jacklings/record';

export const EXTENSION = '.jacky';
const FILE = 2;
const MOST_BYTES = 1_000_000_000;
/** The first line is the longest: it holds the cover. */
const MOST_LINE = 20_000_000;
const TOO_BIG = 'This scene is too big.';
class Version extends Error {}

export const gzipped = (lines: string[]): Promise<Blob> =>
  new Response(new Blob(lines.map(line => `${line}\n`)).stream().pipeThrough(new CompressionStream('gzip'))).blob();

/** Unpacked, as it comes: it errors with a RangeError once it unpacks to more than `most` bytes. */
export function gunzippedBytes(file: Blob, most: number): ReadableStream<Uint8Array<ArrayBuffer>> {
  let bytes = 0;
  return file.stream().pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(part, out) {
      bytes += part.length;
      if (bytes > most) throw new RangeError('Too big.');
      out.enqueue(part);
    },
  }));
}

/** Its lines of text, and whether a line's end was there: only the last may lack it. Throws a RangeError once it unpacks to more than `most` bytes. */
export async function gunzipped(file: Blob, most: number, mostLine: number, line: (text: string, ended: boolean) => void): Promise<void> {
  const reader = gunzippedBytes(file, most).pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      const lines = (rest + part.value).split('\n');
      rest = lines.pop()!;
      if (rest.length > mostLine) throw new Error('A line too long.');
      for (const text of lines) if (text) line(text, true);
    }
    if (rest) line(rest, false);
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  }
}

export async function pack(bundle: Bundle): Promise<Blob> {
  const { record, ...rest } = bundle;
  return gzipped([JSON.stringify({ jacky: FILE, ...rest }), ...record.map(line => JSON.stringify(line))]);
}

/** What a line of JSON holds; nothing if it is the last one, and cut off. Any other that is no JSON throws. */
function heldBy(text: string, ended: boolean): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (ended) throw error;
    return undefined;
  }
}

/** A record kept as lines of JSON, up to its last whole line. Throws if a line before its end is broken. */
export function recordIn(text: string): Line[] {
  const lines = text.split('\n'), last = lines.length - 1;
  return lines.flatMap((line, at) => (line ? heldBy(line, at < last) ?? [] : []) as Line);
}

/** Throws if it is no scene, or unpacks to more than `most` bytes. */
export async function unpack(file: Blob, most = MOST_BYTES): Promise<Bundle> {
  let head: Record<string, unknown> | null = null;
  const record: unknown[] = [];
  try {
    await gunzipped(file, most, MOST_LINE, (text, ended) => {
      const value = heldBy(text, ended);
      if (value === undefined) return;
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(NO_SCENE);
      if (head) return void record.push(value);
      head = value as Record<string, unknown>;
      const version = head.jacky;
      if (version !== FILE) throw new Version(`A file of version ${String(version)}: this player knows version ${FILE}.`);
    });
  } catch (error) {
    throw error instanceof Version ? error : new Error(error instanceof RangeError ? TOO_BIG : NO_SCENE);
  }
  if (!head) throw new Error(NO_SCENE);
  const { jacky: _, ...scene } = head as Record<string, unknown>;
  return checkedBundle({ ...scene, record });
}
