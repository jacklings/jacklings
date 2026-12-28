// Jacklings' own icons, as lucide draws (24 grid, stroke 2, round, no fill), as data: the one source of their drawings.
// Stage, scene and lens share the stage's frame and boards; the jackling's is the logo's glasses.

import type { Named } from '@jacklings/host';

/** lucide's form of an icon: its SVG elements, each a tag and its attributes. */
export type IconNode = [tag: string, attrs: Record<string, string>][];
export type Glyph = Named | 'jackling' | 'project';

export const GLYPHS: Record<Glyph, IconNode> = {
  jackling: [['circle', { cx: '6.5', cy: '12', r: '4.5' }], ['circle', { cx: '17.5', cy: '12', r: '4.5' }], ['path', { d: 'M6.5 12h11' }]],
  stage: [
    ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2' }], ['path', { d: 'M10 3a7 7 0 0 1-7 7' }],
    ['path', { d: 'M14 3a7 7 0 0 0 7 7' }], ['path', { d: 'M3 17h18' }],
  ],
  lens: [['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2' }], ['path', { d: 'M3 17h18' }], ['circle', { cx: '12', cy: '10', r: '4.25' }]],
  scene: [['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2' }], ['path', { d: 'M3 17h18' }], ['path', { d: 'M9.5 6v8l7-4z' }]],
  jackpack: [
    ['path', { d: 'M12 3L16.33 5.5L16.33 10.5L12 13L7.67 10.5L7.67 5.5z' }],
    ['path', { d: 'M16.33 10.5L20.66 13L20.66 18L16.33 20.5L12 18L12 13z' }],
    ['path', { d: 'M7.67 10.5L12 13L12 18L7.67 20.5L3.34 18L3.34 13z' }],
  ],
  project: [
    ['path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' }],
    ['circle', { cx: '12', cy: '13', r: '3.5' }], ['path', { d: 'M2 13h20' }],
  ],
};

export const isGlyph = (name: string): name is Glyph => Object.hasOwn(GLYPHS, name);
