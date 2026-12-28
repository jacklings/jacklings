// How the checks read words from anywhere.

/** A text without the space around it, at most so long; nothing if it is none. */
export const words = (value: unknown, most: number): string | undefined => (typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : undefined);

export const count = (text: string | undefined): number => (text?.trim() ? text.trim().split(/\s+/).length : 0);

export const plain = (text: string): string => text.replace(/\s+/g, ' ').trim();

export const cut = (text: unknown, most: number): string => {
  const said = String(text ?? '');
  return said.length > most ? `${said.slice(0, most)} …` : said;
};

export const isLine = (value: unknown, below: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < below;
