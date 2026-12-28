// What a jackling looks like, in words: its hat, its glasses, the shapes of its head and body, and
// its colour. A look is drawn by the jackling's name when it first wakes, and stays its own.

/** A kind is its word: with another word it is another kind. */
export const LOOK_PARTS = {
  hat: ['pointed', 'crooked', 'top', 'cap', 'beanie', 'brim'],
  glasses: ['round', 'rectangle', 'pilot'],
  head: ['round', 'tall', 'wide', 'block'],
  body: ['coat', 'barrel', 'slim', 'block', 'trousers'],
} as const;

/** The parts a look may go without. */
const WORN = ['hat', 'glasses'] as const;

type Parts = { -readonly [Part in keyof typeof LOOK_PARTS]: typeof LOOK_PARTS[Part][number] };
export type JacklingLook = Omit<Parts, typeof WORN[number]> & Partial<Pick<Parts, typeof WORN[number]>> & { colour: string };

export const isLook = (value: unknown): value is JacklingLook => !!value && typeof value === 'object'
  && Object.entries(LOOK_PARTS).every(([part, kinds]) => {
    const kind = (value as Record<string, unknown>)[part];
    return (kinds as readonly unknown[]).includes(kind) || (kind === undefined && (WORN as readonly string[]).includes(part));
  })
  && /^#[0-9a-f]{6}$/i.test(String((value as Record<string, unknown>).colour));

/** Of a jackling that has no name yet: no hat, no glasses, the plainest head and body, in grey. */
export const UNNAMED: JacklingLook = { head: 'round', body: 'slim', colour: '#9a9a9a' };

/** FNV-1a, stirred once more: without that the kinds are drawn unevenly. */
function numberOf(name: string, part: string, kind: string): number {
  let hash = 2166136261;
  for (const letter of `${name}\n${part}\n${kind}`) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  hash = Math.imul(hash ^ hash >>> 16, 0x85ebca6b);
  hash = Math.imul(hash ^ hash >>> 13, 0xc2b2ae35);
  return (hash ^ hash >>> 16) >>> 0;
}

/** A kind's number depends on the name and its own word only: a new kind takes just the names it is highest for. */
export function drawn<Part extends string>(name: string, part: string, kinds: readonly Part[]): Part[] {
  return kinds.map(kind => [numberOf(name, part, kind), kind] as const).sort(([one], [other]) => other - one).map(([, kind]) => kind);
}

// A colour is a place on the colour wheel of OKLCH, as strong as every other, and as light as its ring.
const STRONG = 0.125, RINGS = [0.72, 0.84, 0.5];
/** A colour too near another's goes on by the golden angle; after `TRIES` steps, round the next ring. */
const STEP = 137.5, TRIES = 24;
/** Degrees the colour of one more is apart from those the other jacklings have, at least. */
const APART = 40, apartFrom = (others: number): number => Math.max(APART, 180 / (others + 1));

// OKLab, by Björn Ottosson: https://bottosson.github.io/posts/oklab/
const colourAt = (degrees: number, light: number): string => {
  const turn = degrees * Math.PI / 180, a = STRONG * Math.cos(turn), b = STRONG * Math.sin(turn);
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map(part => Math.round(255 * Math.min(1, Math.max(0, part <= 0.0031308 ? 12.92 * part : 1.055 * part ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('')}`;
};

function placeOf(colour: string): [number, number, number] {
  const [red, green, blue] = [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16) / 255).map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue), m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue), s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** In degrees of the colour wheel (0 to 180). */
export function apart(one: string, other: string): number {
  const from = placeOf(one), far = Math.hypot(...placeOf(other).map((part, at) => part - from[at]!));
  return 2 * Math.asin(Math.min(1, far / (2 * STRONG))) * 180 / Math.PI;
}

/** Only its colour gives way, to be told apart from those `taken`. */
export function jacklingLook(name: string, taken: Iterable<string> = []): JacklingLook {
  const first = <Part extends string>(part: string, kinds: readonly Part[]): Part => drawn(name, part, kinds)[0]!;
  const has = [...taken], own = numberOf(name, 'colour', '') % 360, near = (colour: string) => Math.min(180, ...has.map(other => apart(other, colour)));
  const tried = RINGS.flatMap(light => Array.from({ length: TRIES }, (_, step) => colourAt((own + step * STEP) % 360, light)));
  const colour = tried.find(one => near(one) >= apartFrom(has.length)) ?? tried.reduce((best, one) => (near(one) > near(best) ? one : best));
  return { hat: first('hat', LOOK_PARTS.hat), glasses: first('glasses', LOOK_PARTS.glasses), head: first('head', LOOK_PARTS.head), body: first('body', LOOK_PARTS.body), colour };
}
