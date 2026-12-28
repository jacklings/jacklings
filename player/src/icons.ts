// Icons: one of Jacklings' own by its name (glyphs.ts), a lucide.dev icon by its name ("footprints"), or a stage's own drawing as the data of
// one SVG path, only ever set as a path's data, never read as markup.

import { createElement, icons, type IconNode } from 'lucide';
import { actOf, type Icon, type Looks } from '@jacklings/looks';
import type { Did, Line } from '@jacklings/record';
import { GLYPHS, isGlyph } from './glyphs.ts';

export const EVENTS = {
  enters: 'sunrise', 'is told': 'bell-ring', dies: 'skull', exits: 'log-out', begins: 'flag', ends: 'flag', shows: 'megaphone', announced: 'megaphone', compacted: 'brain',
} satisfies Partial<Record<Did, string>> & Record<string, string>;

/** A line's icon: the stage's, else one of `own` or the player's for what happened. */
export const iconOf = (looks: Looks, line: Line, did: Did, own: Partial<Record<Did, string>> = {}): Icon =>
  actOf(looks, line)?.icon ?? own[did] ?? (EVENTS as Partial<Record<Did, string>>)[did] ?? 'dot';

const DOT: IconNode = [['circle', { cx: '12', cy: '12', r: '2' }]];
const SVG = 'http://www.w3.org/2000/svg';
const LINE = { viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

function drawing(name: string): IconNode | undefined {
  if (isGlyph(name)) return GLYPHS[name];
  const key = name.replace(/(^|-)([a-z0-9])/g, (_, __, letter: string) => letter.toUpperCase());
  return Object.hasOwn(icons, key) ? (icons as Record<string, IconNode>)[key] : undefined;
}

function ownDrawing(path: string): SVGElement {
  const made = document.createElementNS(SVG, 'svg'), line = document.createElementNS(SVG, 'path');
  for (const [name, value] of Object.entries(LINE)) made.setAttribute(name, value);
  line.setAttribute('d', path);
  made.append(line);
  return made;
}

const unknown = new Set<string>();

export function icon(shown: Icon): SVGElement {
  const path = typeof shown === 'object' && shown && typeof shown.path === 'string' ? shown.path : undefined;
  const name = typeof shown === 'string' ? shown : 'dot', found = path === undefined ? drawing(name) : undefined;
  if (path === undefined && !found && name !== 'dot' && !unknown.has(name)) {
    unknown.add(name);
    console.warn(`There is no icon "${name}" (lucide.dev).`);
  }
  const made = path === undefined ? createElement(found ?? DOT) : ownDrawing(path);
  made.classList.add('icon');
  return made;
}
