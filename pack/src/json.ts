// One value set in the text of a JSON file, or taken out of it, the rest left as it was written, to the byte.

const SPACE = /\s/;

function skipped(text: string, at: number): number {
  while (at < text.length && SPACE.test(text[at]!)) at++;
  return at;
}

/** Where the value from `at` ends. */
function endOf(text: string, at: number): number {
  const first = text[at];
  if (first === '"') {
    for (let i = at + 1; i < text.length; i++) {
      if (text[i] === '\\') i++;
      else if (text[i] === '"') return i + 1;
    }
    throw new Error('A string that does not end.');
  }
  if (first === '{' || first === '[') {
    let depth = 0;
    for (let i = at; i < text.length; i++) {
      const char = text[i];
      if (char === '"') i = endOf(text, i) - 1;
      else if (char === '{' || char === '[') depth++;
      else if ((char === '}' || char === ']') && --depth === 0) return i + 1;
    }
    throw new Error('An object that does not end.');
  }
  let i = at;
  while (i < text.length && !/[\s,}\]]/.test(text[i]!)) i++;
  return i;
}

/** The members of the object from `at`: where each value starts and ends, where its key starts, and where the object closes. */
function membersOf(text: string, at: number): { members: Map<string, [from: number, to: number, key: number]>; close: number } {
  const members = new Map<string, [number, number, number]>();
  let i = skipped(text, at + 1);
  while (text[i] !== '}') {
    const keyEnd = endOf(text, i), key = JSON.parse(text.slice(i, keyEnd)) as string;
    const from = skipped(text, skipped(text, keyEnd) + 1), to = endOf(text, from);
    members.set(key, [from, to, i]);
    i = skipped(text, to);
    if (text[i] === ',') i = skipped(text, i + 1);
  }
  return { members, close: i };
}

/** One step of indent: the shortest a line begins with. */
const indentOf = (text: string): string => text.match(/^[ \t]+(?=\S)/gm)?.reduce((one, other) => (other.length < one.length ? other : one)) ?? '  ';

/** The indent of the line `at` is on. */
const lineStart = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))![0];

/** `value` as written at the indent of the line it starts on. */
const written = (value: unknown, indent: string, at: string): string => JSON.stringify(value, null, indent).replaceAll('\n', `\n${at}`);

/** The text with `path` set to `value`, an object made on the way where there is none. */
export function withValue(text: string, path: string[], value: unknown): string {
  const indent = indentOf(text);
  let object = skipped(text, 0);
  if (text[object] !== '{') throw new Error('This is no JSON object.');
  for (const [step, key] of path.entries()) {
    const { members, close } = membersOf(text, object), found = members.get(key), last = step === path.length - 1;
    if (found && (last || text[found[0]] === '{')) {
      if (last) return `${text.slice(0, found[0])}${written(value, indent, lineStart(text, found[0]))}${text.slice(found[1])}`;
      object = found[0];
      continue;
    }
    if (found) throw new Error(`"${path.slice(0, step + 1).join('.')}" is no object.`);
    const outer = lineStart(text, close), inner = outer + indent;
    const made = path.slice(step + 1).reduceRight<unknown>((held, name) => ({ [name]: held }), value);
    const member = `${JSON.stringify(key)}: ${written(made, indent, inner)}`;
    const before = text.slice(0, close).replace(/\s*$/, ''), opened = before.endsWith('{');
    return `${before}${opened ? '' : ','}\n${inner}${member}\n${outer}${text.slice(close)}`;
  }
  return text;
}

/** The text without the value at `path`; as it was where there is none. */
export function withoutValue(text: string, path: string[]): string {
  let object = skipped(text, 0);
  for (const [step, key] of path.entries()) {
    if (text[object] !== '{') return text;
    const { members, close } = membersOf(text, object), found = members.get(key);
    if (!found) return text;
    if (step < path.length - 1) {
      object = found[0];
      continue;
    }
    const all = [...members.values()], at = all.indexOf(found), before = all[at - 1], after = all[at + 1];
    if (before) return text.slice(0, before[1]) + text.slice(found[1]);
    return after ? text.slice(0, found[2]) + text.slice(after[2]) : text.slice(0, object + 1) + text.slice(close);
  }
  return text;
}
