// The words over a picture of the stage, each at whoever says or thinks them: a bubble with a tail, or a cloud. A
// quote whose jackling is not in the picture goes below it; anyone else out of it speaks from the edge.

import * as THREE from 'three';
import { el } from '../dom.ts';
import { lineWidth, opacityOf, scrolled, typeSize, type Words } from '../words.ts';
import { cloud, edgeTowards, isIn, outline, placed, type Box, type Face } from './placing.ts';

/** Words with whose they are. `name`: where nothing at the jackling says it already. */
export interface Told extends Words { colour: string; name?: string }
export interface Head { at: THREE.Vector3; radius: number }

const USUAL_WIDE = 1200, UNIT = { least: 0.8, most: 1.6 };
/** How far a bubble is off its face: room for its tail. */
const GAPS: Record<Words['shape'], number> = { said: 22, thought: 40 };
/** Lines in sight at once, by how many speak: the more of them, the less room for each. */
const LINES = [6, 6, 4, 3];
/** Pixels of the picture's lower edge that the controls take. */
const CONTROLS = 72;
const SLIDES = 0.1, JUMPS = 90;
const SVG = 'http://www.w3.org/2000/svg';

interface Bubble { node: HTMLElement; svg: SVGElement; box: HTMLElement; view: HTMLElement; run: HTMLElement; key: string; drawn: string; place?: number; at?: { x: number; y: number }; slip: { x: number; y: number }; face?: Face }

const shaped = (tag: string, given: Record<string, string | number>): SVGElement => {
  const made = document.createElementNS(SVG, tag) as SVGElement;
  for (const [name, value] of Object.entries(given)) made.setAttribute(name, String(value));
  return made;
};

function made(words: Told, key: string): Bubble {
  const run = el('div', 'run', words.text), view = el('div', 'text', run), box = el('div', 'box', words.name ? el('b', '', words.name) : '', view), svg = shaped('svg', {});
  const node = el('div', `bubble ${words.shape}${words.loudness ? ` ${words.loudness}` : ''}`, svg, box);
  node.style.setProperty('--who', words.colour);
  node.style.setProperty('--type', String(typeSize(words.text)));
  node.style.setProperty('--line', String(lineWidth(words.text)));
  return { node, svg, box, view, run, key, drawn: '', slip: { x: 0, y: 0 } };
}

export class Bubbles {
  readonly node = el('div', 'bubbles');
  private readonly all = new Map<number, Bubble>();
  private wide = 0;
  private high = 0;
  private readonly below: HTMLElement;

  /** `below`: where a quote goes whose jackling is not in the picture. */
  constructor(below: HTMLElement) {
    this.below = below;
  }

  size(wide: number, high: number): void {
    this.wide = wide;
    this.high = high;
  }

  dispose(): void {
    this.draw([], new Map(), new THREE.PerspectiveCamera(), 0, [], 0);
    this.node.remove();
  }

  /** `heads`: of all in the scene, by number. `covered`: the part of the picture on its right that a panel covers. `clear`: what else is over the picture. Gives whether one still slides to its place. */
  draw(told: readonly Told[], heads: ReadonlyMap<number, Head>, camera: THREE.PerspectiveCamera, covered: number, clear: readonly Box[], passed: number): boolean {
    const wanted = told.filter(words => words.quoted || heads.has(words.who)), room = this.wide * (1 - covered), unit = Math.min(UNIT.most, Math.max(UNIT.least, room / USUAL_WIDE));
    for (const [who, bubble] of this.all) if (!wanted.some(words => words.who === who)) { bubble.node.remove(); this.all.delete(who); }
    if (!wanted.length) return false;
    const picture: Box = { left: 8, top: 10, right: room - 8, bottom: this.high - Math.min(CONTROLS, this.high * 0.2) }, whole: Box = { left: 0, top: 0, right: room, bottom: this.high };
    const faces = new Map([...heads].map(([who, head]) => [who, this.faceOf(head, camera)] as const)), seen = [...faces.values()].flatMap(({ face, behind }) => (!behind && isIn(whole, face) ? [face] : []));
    const taken: Box[] = [];
    let slides = false;
    for (const words of wanted) {
      const key = JSON.stringify([words.line, words.text, words.shape, words.name, words.colour]), had = this.all.get(words.who), bubble = had?.key === key ? had : made(words, key);
      if (bubble !== had) { had?.node.remove(); this.all.set(words.who, bubble); }
      const found = faces.get(words.who), inside = !!found && !found.behind && isIn(whole, found.face), home = words.quoted && !inside ? this.below : this.node;
      if (bubble.node.parentElement !== home) { home.append(bubble.node); bubble.place = bubble.at = undefined; bubble.drawn = ''; }
      bubble.node.classList.toggle('outside', home === this.below);
      bubble.node.style.setProperty('--unit', `${unit}px`);
      bubble.node.style.setProperty('--lines', String(LINES[Math.min(wanted.length, LINES.length) - 1]));
      bubble.node.style.setProperty('--room', `${room}px`);
      bubble.node.style.opacity = String(Math.round(opacityOf(words) * 100) / 100);
      const wide = bubble.box.offsetWidth, high = bubble.box.offsetHeight, shows = bubble.view.clientHeight, long = bubble.run.offsetHeight;
      bubble.run.style.transform = long > shows ? `translateY(${-Math.round(scrolled(words.text, words.since, shows / long) * (long - shows) * 10) / 10}px)` : '';
      bubble.view.classList.toggle('scrolls', long > shows + 1);
      if (home === this.below) { this.outlined(bubble, words, wide, high); continue; }
      const face = inside ? found!.face : { ...edgeTowards(whole, found!.behind ? { x: room - found!.face.x, y: this.high } : found!.face), r: 0 };
      const cut = !bubble.face || Math.hypot(face.x - bubble.face.x, face.y - bubble.face.y) > JUMPS;
      const { box, number } = placed(wide, high, face, GAPS[words.shape] * unit, picture, seen, taken, clear, cut ? undefined : bubble.place), was = bubble.at;
      if (cut) bubble.slip = { x: 0, y: 0 };
      else if (was && number !== bubble.place) bubble.slip = { x: was.x - box.left, y: was.y - box.top };
      const left = Math.exp(-passed / SLIDES);
      bubble.slip = { x: bubble.slip.x * left, y: bubble.slip.y * left };
      if (Math.hypot(bubble.slip.x, bubble.slip.y) < 0.5) bubble.slip = { x: 0, y: 0 };
      else slides = true;
      bubble.at = { x: box.left + bubble.slip.x, y: box.top + bubble.slip.y };
      bubble.place = number;
      bubble.face = face;
      taken.push(box);
      bubble.node.style.transform = `translate(${Math.round(bubble.at.x)}px, ${Math.round(bubble.at.y)}px)`;
      const tip = { x: face.x - bubble.at.x, y: face.y - bubble.at.y }, middle = { x: wide / 2 - tip.x, y: high / 2 - tip.y }, off = Math.hypot(middle.x, middle.y) || 1;
      this.outlined(bubble, words, wide, high, { x: tip.x + middle.x / off * face.r, y: tip.y + middle.y / off * face.r });
    }
    return slides;
  }

  private outlined(bubble: Bubble, { shape }: Told, wide: number, high: number, tip?: { x: number; y: number }): void {
    const drawn = `${wide} ${high} ${Math.round(tip?.x ?? NaN)} ${Math.round(tip?.y ?? NaN)}`;
    if (drawn === bubble.drawn) return;
    bubble.drawn = drawn;
    if (shape === 'said') return bubble.svg.replaceChildren(shaped('path', { d: outline(wide, high, tip) }));
    const { path, puffs } = cloud(wide, high, tip);
    bubble.svg.replaceChildren(...puffs.map(({ x, y, r }) => shaped('circle', { cx: x, cy: y, r })), shaped('path', { d: path }));
  }

  private faceOf({ at, radius }: Head, camera: THREE.PerspectiveCamera): { face: Face; behind: boolean } {
    const inView = at.clone().applyMatrix4(camera.matrixWorldInverse), on = at.clone().project(camera);
    const r = radius / Math.max(-inView.z, 0.01) * camera.projectionMatrix.elements[5]! * this.high / 2;
    return { face: { x: (on.x + 1) / 2 * this.wide, y: (1 - on.y) / 2 * this.high, r }, behind: inView.z >= 0 };
  }
}
