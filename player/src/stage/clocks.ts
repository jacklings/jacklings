// The faces of the clocks on the stage, in glowing digits on every side wide enough: each shows the time a phase has left, as
// the record's phase lines say it, every second.

import * as THREE from 'three';
import { clockSaid, type Look, type Looks, type Part } from '@jacklings/looks';
import type { Standing } from '../staged.ts';
import { restOf } from './blocks.ts';
import { geometry } from './paint.ts';
import { shapeOf } from './rig.ts';
import { SIXTEENTH, middleOf, orient } from './space.ts';

const DIGITS = '#ff5b3a', SCREEN = '#16181c';
const WIDE = 260, HIGH = 120;
const RIM = 1, OUT = 0.05;

interface Face { shows: NonNullable<Look['clock']>; canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; material: THREE.Material; text: string }

/** The sides of a clock part that show its time: front and back, and the other two where they are at least as wide as high. Each by its turn, its width, and how far out it is. */
export const sidesOf = ({ size: [wide, high, deep] }: Pick<Part, 'size'>): { turn: number; wide: number; out: number }[] =>
  [0, 1, 2, 3].map(quarter => ({ turn: quarter * Math.PI / 2, ...quarter % 2 ? { wide: deep, out: wide / 2 } : { wide, out: deep / 2 } })).filter((side, quarter) => quarter % 2 === 0 || side.wide >= high);

export class Clocks {
  readonly object = new THREE.Group();
  private faces: Face[] = [];
  private drawn: readonly Standing[] | null = null;

  get ticking(): boolean {
    return this.faces.length > 0;
  }

  /** `blocks`: a new list whenever one of them changed. */
  draw(blocks: readonly Standing[], shapes: Looks['shapes']): void {
    if (blocks === this.drawn) return;
    this.drawn = blocks;
    for (const { texture, material } of this.faces) { texture.dispose(); material.dispose(); }
    this.object.clear();
    this.faces = blocks.flatMap(block => {
      const look = shapeOf(shapes, block.worn.shape), boxes = look?.parts.filter(part => part.shows === 'clock') ?? [], shows = block.drawn.clock;
      if (!shows || !look || !boxes.length) return [];
      const canvas = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH });
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), clock = new THREE.Group();
      clock.position.copy(middleOf(block.at));
      orient(clock, block.turn, block.tilt);
      for (const box of boxes) {
        const high = box.size[1], sides = new THREE.Group();
        sides.position.set(...restOf(look, box)).multiplyScalar(SIXTEENTH);
        for (const { turn, wide, out } of sidesOf(box)) {
          const side = new THREE.Mesh(geometry(`face ${wide} ${high}`, () => new THREE.PlaneGeometry((wide - 2 * RIM) * SIXTEENTH, (high - 2 * RIM) * SIXTEENTH)), material);
          side.position.set(Math.sin(turn), 0, Math.cos(turn)).multiplyScalar((out + OUT) * SIXTEENTH);
          side.rotation.y = turn;
          sides.add(side);
        }
        clock.add(sides);
      }
      this.object.add(clock);
      return [{ shows, canvas, texture, material, text: '' }];
    });
  }

  at(seconds: number, left: (kind: string, seconds: number) => number | undefined): void {
    for (const face of this.faces) {
      const text = clockSaid(left(face.shows.phase, seconds) ?? 0, face.shows.format);
      if (text === face.text) continue;
      face.text = text;
      const paint = face.canvas.getContext('2d')!;
      paint.fillStyle = SCREEN;
      paint.fillRect(0, 0, WIDE, HIGH);
      paint.font = `bold ${text.length > 5 ? 56 : text.length > 4 ? 72 : 88}px ui-monospace, Menlo, Consolas, monospace`;
      paint.textAlign = 'center';
      paint.textBaseline = 'middle';
      paint.fillStyle = DIGITS;
      paint.shadowColor = DIGITS;
      paint.shadowBlur = 14;
      paint.fillText(text, WIDE / 2, HIGH / 2 + 4);
      paint.shadowBlur = 0;
      face.texture.needsUpdate = true;
    }
  }
}
