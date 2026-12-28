// Words on the stage, as elements laid over the picture: what a stage writes at a place, the
// names jacklings gave to places and things, and how speech bubbles keep out of each other's way.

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

const GAP = 6;

type Box = { left: number; right: number; top: number; bottom: number };
const meet = (one: Box, other: Box) => one.left < other.right && one.right > other.left && one.top < other.bottom && one.bottom > other.top;

function put(node: HTMLElement, side: number, up: number): void {
  const [x, y] = [Math.round(side), Math.round(up)], first = node.dataset.lifted === undefined;
  if (!first && Number(node.dataset.side) === x && Number(node.dataset.lifted) === y) return;
  node.dataset.side = String(x);
  node.dataset.lifted = String(y);
  node.style.translate = x || y ? `${x}px ${-y}px` : '';
  if (first) requestAnimationFrame(() => node.classList.add('placed'));
}

export function spread(picture: DOMRect, anchors: HTMLElement[]): void {
  const placed: Box[] = [], bubbles: (Box & { node: HTMLElement })[] = [];
  for (const anchor of anchors) {
    const node = anchor.querySelector<HTMLElement>('.bubble');
    if (!node) continue;
    const box = anchor.getBoundingClientRect(), left = box.left + node.offsetLeft, top = box.top + node.offsetTop;
    bubbles.push({ node, left, right: left + node.offsetWidth, top, bottom: top + node.offsetHeight });
  }
  bubbles.sort((a, b) => Number(a.node.dataset.order) - Number(b.node.dataset.order));
  for (const bubble of bubbles) {
    const at = (side: number, up: number): Box => ({ left: bubble.left + side, right: bubble.right + side, top: bubble.top - up, bottom: bubble.bottom - up });
    const free = (box: Box) => !placed.some(other => meet(box, other));
    const inside = (box: Box) => box.top >= picture.top + GAP && box.left >= picture.left && box.right <= picture.right;
    let side = Number(bubble.node.dataset.side ?? 0), up = Number(bubble.node.dataset.lifted ?? 0);
    if (bubble.node.dataset.lifted === undefined || !free(at(side, up)) || !inside(at(side, up))) {
      const width = bubble.right - bubble.left + GAP;
      let found: [number, number] | null = null, overHead = 0;
      for (const column of [0, -1, 1, -2, 2]) {
        let lift = 0;
        for (let moved = true; moved;) {
          moved = false;
          for (const other of placed) {
            if (!meet(at(column * width, lift), other)) continue;
            lift = bubble.bottom - other.top + GAP;
            moved = true;
          }
        }
        if (column === 0) overHead = lift;
        if (inside(at(column * width, lift))) { found = [column * width, lift]; break; }
      }
      [side, up] = found ?? [0, overHead];
    }
    placed.push(at(side, up));
    put(bubble.node, side, up);
  }
}
