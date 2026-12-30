// What an AI gives a tool, a jackling's or the record's: the check of what a tool is given against what it asks for, which
// refuses a wrong shape and makes nothing else of it; and a tool's arguments as the minds read them.

import type { Arg, Args } from './stage.ts';

type NumberArg = Extract<Arg, { type: 'number' }>;

const wanted = ({ whole, min, max }: NumberArg): string => `a ${whole ? 'whole ' : ''}number${
  min !== undefined && max !== undefined ? ` from ${min} to ${max}` : min !== undefined ? `, ${min} or more` : max !== undefined ? `, ${max} or less` : ''}`;

/** What it is, with its limits: not every AI is shown those of the schema. */
const told = (arg: Arg): string | undefined => {
  if (arg.type !== 'number' || (arg.min === undefined && arg.max === undefined)) return arg.about;
  return arg.about ? `${arg.about} (${wanted(arg)})` : wanted(arg);
};

export function given(args: Args, raw: unknown): Record<string, unknown> | string {
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [name, arg] of Object.entries(args)) {
    const value = from[name], Name = name[0]!.toUpperCase() + name.slice(1);
    if (value === undefined || value === null || value === '') {
      if (arg.optional) continue;
      return `${Name} is missing.`;
    }
    if (arg.type === 'number') {
      const right = typeof value === 'number' && Number.isFinite(value) && (!arg.whole || Number.isInteger(value))
        && (arg.min === undefined || value >= arg.min) && (arg.max === undefined || value <= arg.max);
      if (!right) return `${Name} must be ${wanted(arg)}.`;
    } else if (arg.type === 'one of') {
      if (typeof value !== 'string' || !arg.options.includes(value)) return `${Name} must be one of: ${arg.options.join(', ')}.`;
    } else if (typeof value !== 'string') {
      return `${Name} must be plain text${arg.about ? `: ${arg.about}` : ''}.`;
    }
    result[name] = value;
  }
  return result;
}

export function schema(args: Args): { type: 'object'; properties: Record<string, unknown>; required: string[] } {
  const properties = Object.fromEntries(Object.entries(args).map(([name, arg]) => [name, {
    ...(arg.type === 'number' ? { type: arg.whole ? 'integer' : 'number', minimum: arg.min, maximum: arg.max }
      : arg.type === 'one of' ? { type: 'string', enum: arg.options } : { type: 'string' }),
    description: told(arg),
  }]));
  return { type: 'object', properties, required: Object.keys(args).filter(name => !args[name]!.optional) };
}
