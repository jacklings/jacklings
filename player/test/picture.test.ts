// A player as a picture on a page about something else: it plays, silent, and leaves the page its keys and its pointer.
// The page here is a stand-in that takes whatever the player draws, and notes what it asks of it.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { unpack } from '@jacklings/scene';

/** Stands for anything drawn or drawn on: any member of it is another, any call answers one, and what is set stays. */
function anything(own: Record<string, unknown> = {}): any {
  const kept = new Map<PropertyKey, unknown>(Object.entries(own));
  return new Proxy(function () {}, {
    get: (_, name) => {
      if (name === Symbol.toPrimitive) return () => 0;
      if (name === Symbol.iterator) return [][Symbol.iterator];
      if (typeof name === 'symbol' || name === 'then') return undefined;
      if (!kept.has(name)) kept.set(name, anything());
      return kept.get(name);
    },
    set: (_, name, value) => { kept.set(name, value); return true; },
    has: () => true,
    apply: () => anything(),
    construct: () => anything(),
  });
}

const gl = () => anything({
  getParameter: () => 'WebGL 2.0', getExtension: () => null, getContextAttributes: () => ({}), getShaderPrecisionFormat: () => ({ precision: 23 }),
  getProgramInfoLog: () => '', getShaderInfoLog: () => '', getSupportedExtensions: () => [], isContextLost: () => false,
});
const element = () => anything({
  querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, right: 960, top: 0, bottom: 540, width: 960, height: 540 }),
  clientWidth: 960, clientHeight: 540, offsetHeight: 20, childNodes: [], children: [], checkVisibility: () => false, contains: () => false,
  getContext: (kind: string) => (kind.startsWith('webgl') ? gl() : anything({ measureText: () => ({ width: 10 }) })), toDataURL: () => '',
});

const heard: string[] = [];
let sounds = 0;
const frames: (() => void)[] = [];
Object.assign(globalThis, {
  document: anything({ createElement: element, createElementNS: element, createTextNode: element, hidden: false, fullscreenElement: null, addEventListener: (what: string) => { heard.push(what); } }),
  window: globalThis, self: globalThis, devicePixelRatio: 1,
  requestAnimationFrame: (frame: () => void) => frames.push(frame),
  ResizeObserver: class { observe() {} disconnect() {} },
  AudioContext: class { constructor() { sounds++; return anything(); } },
  cancelAnimationFrame: () => {}, getComputedStyle: () => ({ rowGap: '6px' }), matchMedia: () => ({ matches: false }), HTMLElement: class {}, Node: class {}, Image: class {}, DOMRect: class {},
});
const { Player } = await import('../src/player.ts');
const scene = await unpack(new Blob([readFileSync(join(import.meta.dirname, '..', 'examples', 'orchard.jacky'))]));

function played(picture: boolean) {
  heard.length = sounds = 0;
  const said: string[] = [], root = element();
  const player = new Player(root, { picture, onPlay: () => said.push('plays'), onStop: () => said.push('stops') });
  player.load(scene, { play: true });
  frames.splice(0).forEach(frame => frame());
  const now = { inert: root.inert, keys: heard.includes('keydown'), sound: sounds > 0 };
  return { player, said, now };
}

test('as a picture it takes no key and no pointer, and makes no sound; else it takes and makes them', () => {
  const picture = played(true), usual = played(false);
  assert.deepEqual(picture.now, { inert: true, keys: false, sound: false });
  assert.deepEqual(usual.now, { inert: false, keys: true, sound: true });
  picture.player.close();
  usual.player.close();
});

test('its page plays and pauses it, and is told each time once', () => {
  const { player, said } = played(true);
  player.pause();
  player.pause();
  player.play();
  player.play();
  player.close();
  assert.deepEqual(said, ['plays', 'stops', 'plays', 'stops']);
});
