// Words on the stage, as elements laid over the picture: what a stage writes at a place, and
// the names jacklings gave to places and things.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { el } from '../dom.ts';
import { icon } from '../icons.ts';
import type { NamedPlace } from '../names.ts';
import type { Sign } from '../staged.ts';
import { spot } from './space.ts';

export function tag(text: string, colours: string[]): HTMLElement {
  const made = el('span', 'tag', icon('tag'), text);
  const stripes = colours.map((colour, at) => `${colour} ${at / colours.length * 100}% ${(at + 1) / colours.length * 100}%`);
  if (colours.length) made.style.setProperty('--by', colours.length > 1 ? `linear-gradient(100deg, ${stripes.join(', ')})` : colours[0]!);
  return made;
}

class Labels<Wanted> {
  readonly object = new THREE.Group();
  private drawn = '';
  private readonly make: (wanted: Wanted) => CSS2DObject[];

  constructor(make: (wanted: Wanted) => CSS2DObject[]) {
    this.make = make;
  }

  draw(wanted: Wanted): void {
    const key = JSON.stringify(wanted);
    if (key === this.drawn) return;
    this.drawn = key;
    this.object.clear();
    const made = this.make(wanted);
    if (made.length) this.object.add(...made);
  }
}

export const signs = () => new Labels<Sign[]>(wanted => wanted.map(({ at: [x, y, z], text }) => {
  const sign = new CSS2DObject(el('div', 'sign on', text));
  sign.position.copy(spot(x + 0.5, y + 0.5, z + 0.5));
  return sign;
}));

export const names = (colourOf: (number: number) => string) => new Labels<NamedPlace[]>(wanted => wanted.map(({ at: [x, y, z], names }) => {
  const label = new CSS2DObject(el('div', 'tags', ...names.map(name => tag(name.text, name.by.map(colourOf)))));
  label.position.copy(spot(x + 0.5, y + 0.5, z + 0.1));
  label.center.set(0.5, 1);
  return label;
}));
