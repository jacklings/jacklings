// What an AI gives a tool, a jackling's or the record's: the check of what a tool is given against what it asks for,
// and a tool's arguments as the minds read them.

import type { Args } from './stage.ts';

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
      const number = Number(value);
      const range = arg.min !== undefined && arg.max !== undefined ? ` from ${arg.min} to ${arg.max}`
        : arg.min !== undefined ? `, ${arg.min} or more` : arg.max !== undefined ? `, ${arg.max} or less` : '';
      const wrong = Number.isNaN(number) || (arg.whole && !Number.isInteger(number))
        || (arg.min !== undefined && number < arg.min) || (arg.max !== undefined && number > arg.max);
      if (wrong) return `${Name} must be a ${arg.whole ? 'whole ' : ''}number${range}.`;
      result[name] = number;
    } else if (arg.type === 'one of') {
      if (!arg.options.includes(String(value))) return `${Name} must be one of: ${arg.options.join(', ')}.`;
      result[name] = String(value);
    } else {
      result[name] = String(value);
    }
  }
  return result;
}

export function schema(args: Args): { type: 'object'; properties: Record<string, unknown>; required: string[] } {
  const properties = Object.fromEntries(Object.entries(args).map(([name, arg]) => [name, {
    ...(arg.type === 'number' ? { type: arg.whole ? 'integer' : 'number', minimum: arg.min, maximum: arg.max }
      : arg.type === 'one of' ? { type: 'string', enum: arg.options } : { type: 'string' }),
    description: arg.about,
  }]));
  return { type: 'object', properties, required: Object.keys(args).filter(name => !args[name]!.optional) };
}
