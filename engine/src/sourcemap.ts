// The source map at the end of a built rules file: put there by the builder (@jacklings/pack), read here to
// tell where a place in the rules is in its author's files.

const INLINE = '\n//# sourceMappingURL=data:application/json;base64,';
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

interface SourceMap { version: number; sources: string[]; names: string[]; mappings: string }
interface Segment { column: number; source: number; line: number; sourceColumn: number }

export const withMap = (code: string, map: SourceMap): string => `${code}${INLINE}${Buffer.from(JSON.stringify(map)).toString('base64')}\n`;

function numbers(segment: string): number[] {
  const found: number[] = [];
  let value = 0, shift = 0;
  for (const letter of segment) {
    const digit = DIGITS.indexOf(letter);
    value += (digit & 31) << shift;
    if (digit & 32) { shift += 5; continue; }
    found.push(value & 1 ? -(value >> 1) : value >> 1);
    value = shift = 0;
  }
  return found;
}

function segments({ mappings }: SourceMap): Segment[][] {
  let source = 0, line = 0, sourceColumn = 0;
  return mappings.split(';').map(built => {
    let column = 0;
    return built.split(',').flatMap(text => {
      const [byColumn, bySource, byLine, bySourceColumn] = numbers(text);
      if (byColumn === undefined) return [];
      column += byColumn;
      if (bySource === undefined) return [];
      source += bySource; line += byLine ?? 0; sourceColumn += bySourceColumn ?? 0;
      return [{ column, source, line, sourceColumn }];
    });
  });
}

/** Line and column count from 1. */
export function placesOf(rules: string): (line: number, column: number) => string | undefined {
  let read: { map: SourceMap; lines: Segment[][] } | null | undefined;
  return (line, column) => {
    if (read === undefined) {
      const at = rules.lastIndexOf(INLINE);
      try {
        const map = at < 0 ? null : JSON.parse(Buffer.from(rules.slice(at + INLINE.length).trim(), 'base64').toString()) as SourceMap;
        read = map && { map, lines: segments(map) };
      } catch {
        read = null;
      }
    }
    const built = read?.lines[line - 1];
    const found = built?.findLast(segment => segment.column <= column - 1) ?? built?.[0];
    return found && `${read!.map.sources[found.source]}:${found.line + 1}:${found.sourceColumn + 1}`;
  };
}
