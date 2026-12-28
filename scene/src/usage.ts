// What an AI used, as it reports it, kept beside the record: of a lens in its layer, of each
// jackling's mind in the scene's usage, with the moments its mind summarised its conversation.

/** Tokens, as the AI reports them: an estimate. */
export interface Usage { input: number; cached: number; output: number }

/** Of a jackling's mind. `compacted`: the lines after which its AI replaced the conversation so far by its own summary. */
export interface MindUsage extends Usage { compacted?: number[] }

export const NO_USAGE: Usage = { input: 0, cached: 0, output: 0 };

export const COMPACTED = 'Its AI replaced the conversation so far by its own summary, to save tokens. Details from before may be gone.';

const amount = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0);
const read = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;

/** Its tokens alone, of anything that holds them; what is not a count is 0. */
export const usageOf = (raw: unknown): Usage => ({ input: amount(read(raw).input), cached: amount(read(raw).cached), output: amount(read(raw).output) });

export const added = (one: Usage, other: Usage): Usage =>
  ({ input: one.input + other.input, cached: one.cached + other.cached, output: one.output + other.output });

/** `lines`: how long the record is; a moment past its end is left out. */
export function mindUsageOf(raw: unknown, lines: number): MindUsage {
  const given = read(raw).compacted, compacted = Array.isArray(given) ? given.filter(line => Number.isInteger(line) && line >= 0 && line < lines) : [];
  return { ...usageOf(raw), ...compacted.length && { compacted } };
}

/** By line: the jacklings whose minds summarised their conversation after it. */
export function compactionsOf(usage: Readonly<Record<number, MindUsage>>): Map<number, number[]> {
  const found = new Map<number, number[]>();
  for (const [who, used] of Object.entries(usage))
    for (const line of used.compacted ?? []) found.set(line, [...found.get(line) ?? [], Number(who)]);
  return found;
}
