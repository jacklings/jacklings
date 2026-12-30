// A card: what a stage, a lens or a JackPack is, for people, carried in the same place by each, with a cover as a
// scene's.

import { COVER, COVER_BYTES, TEASER, WATCH, coverBytes, coverOf, isCover } from '@jacklings/scene';

export interface Card {
  title: string;
  /** One paragraph. */
  about: string;
  /** One short line that makes you want to see it, a question or a hook: at most TEASER words. A stage has one. */
  teaser?: string;
  /** What matters on a stage, for whoever watches a scene of it and for the AIs of lenses: one to three sentences, at most WATCH characters.
   * It says what to see, never how to show it. */
  watch?: string;
  /** For people only, never told to an AI: what happens there, in a few short lines (POINTS). */
  points?: string[];
  /** Its author has not finished it: it may be wrong or change. People see it marked so; no AI is told. */
  alpha?: true;
  /** What others may do with it, as its author states it: an SPDX identifier ("MIT") or, for a text of one's own,
   * "SEE LICENSE IN <file>", as npm has it. Its text lies beside it (`licenseFile`). Left out: all rights reserved. */
  license?: string;
  /** The text of the licence it states. */
  licenseText?: string;
  /** A JPEG as a data URL. */
  cover: string | null;
}

/** A card without the files beside it: what its author writes. */
export type CardText = Omit<Card, 'cover' | 'licenseText'>;

/** The bytes of a file that lies beside what has a card, by its name; null for none. */
export type Beside = (file: string) => Uint8Array | null;
type Said = { [Field in keyof CardText]?: unknown };

/** In its order. */
const FIELDS = Object.keys({ title: 0, about: 0, teaser: 0, watch: 0, points: 0, alpha: 0, license: 0 } satisfies Record<keyof CardText, 0>) as (keyof CardText)[];

export const POINTS = { least: 3, most: 4, characters: 120 } as const;

export const LICENSE = 'LICENSE', LICENSE_CHARACTERS = 100_000;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9.+-]{0,60}$/, IN_FILE = /^SEE LICENSE IN ([\w-][\w .-]{0,80})$/;

/** The file a stated licence has its text in; null for what states none rightly. */
export const licenseFile = (license: string): string | null => IN_FILE.exec(license)?.[1] ?? (IDENTIFIER.test(license) ? LICENSE : null);

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const NO_COVER = `Its ${COVER} is no JPEG of at most ${COVER_BYTES / 1_000_000} MB.`;

/** Why this cannot be a card's text, in a sentence; null if it can. */
export function cardProblem({ title, about, teaser, watch, points, alpha, license }: Said): string | null {
  if (!isText(title)) return 'It has no title.';
  if (!isText(about)) return 'It says nothing of what it is: its about is one paragraph.';
  if (teaser !== undefined && !(isText(teaser) && teaser.trim().split(/\s+/).length <= TEASER.words && !teaser.includes('\n')))
    return `Its teaser is one short line of at most ${TEASER.words} words.`;
  if (watch !== undefined && !(isText(watch) && watch.length <= WATCH.characters && !watch.includes('\n')))
    return `Its watch is one to three sentences on what to watch for, at most ${WATCH.characters} characters.`;
  if (points !== undefined && !(Array.isArray(points) && points.length >= POINTS.least && points.length <= POINTS.most
    && points.every(one => isText(one) && one.length <= POINTS.characters))) return `Its points are ${POINTS.least} to ${POINTS.most} lines of at most ${POINTS.characters} characters each.`;
  if (alpha !== undefined && alpha !== true) return 'Its alpha is true, or left out once it is finished.';
  if (license !== undefined && !(typeof license === 'string' && licenseFile(license)))
    return `Its license is one SPDX identifier, e.g. "MIT", or "SEE LICENSE IN <file>" for a text of your own, not ${JSON.stringify(license)}. Leave it out to reserve all rights.`;
  return null;
}

const isLicenseText = (text: unknown): text is string => isText(text) && text.length <= LICENSE_CHARACTERS;

/** Why a licence stated so does not go with the files beside it, in a sentence; null if it does. */
function licenseProblem(license: string | undefined, beside: Beside): string | null {
  if (license === undefined) return beside(LICENSE) ? `There is a ${LICENSE} beside it, but it states no license: name it, e.g. license: "MIT", or take the file away.` : null;
  const file = licenseFile(license)!, bytes = beside(file);
  if (!bytes) return `Its license is "${license}", but the text is missing: put it in a file called ${file} beside it, so that it travels along.`;
  return isLicenseText(decoded(bytes)) ? null : `Its ${file} is empty, or longer than ${LICENSE_CHARACTERS} characters: it holds the text of its licence.`;
}

const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** The card of this text, with its cover and the text of its licence from the files beside it. Throws with a sentence if it is none. */
export function cardOf(text: Said, beside: Beside): Card {
  const cover = beside(COVER), said = text as CardText;
  const problem = cardProblem(text) ?? (cover && !isCover(cover) ? NO_COVER : null) ?? licenseProblem(said.license, beside);
  if (problem) throw new Error(problem);
  return { ...textOf(said), ...said.license !== undefined && { licenseText: decoded(beside(licenseFile(said.license)!)!) }, cover: cover && coverOf(cover) };
}

/** Of what carries a card, its text only. */
export const textOf = (carries: CardText): CardText =>
  Object.fromEntries(FIELDS.flatMap(field => (carries[field] === undefined ? [] : [[field, carries[field]]]))) as unknown as CardText;

/** Of what carries a card, all else. */
export const withoutCard = <Carries extends CardText>(carries: Carries): Omit<Carries, keyof CardText> =>
  Object.fromEntries(Object.entries(carries).filter(([name]) => !(FIELDS as string[]).includes(name))) as Omit<Carries, keyof CardText>;

/** A card as a file carries it. Throws with a sentence if it is none. */
export function cardIn(raw: unknown): Card {
  const given = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const { cover, license, licenseText } = given;
  const problem = cardProblem(given) ?? (cover !== null && !coverBytes(cover) ? NO_COVER : null)
    ?? ((license === undefined) !== (licenseText === undefined) || (licenseText !== undefined && !isLicenseText(licenseText)) ? 'Its license and the text of it belong together.' : null);
  if (problem) throw new Error(problem);
  return { ...textOf(given as unknown as CardText), ...license !== undefined && { licenseText: licenseText as string }, cover: cover as string | null };
}
