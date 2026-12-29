// A page for the player in Node: a stand-in that takes whatever the player draws. Import it before the player.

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
export const element = () => anything({
  querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, right: 960, top: 0, bottom: 540, width: 960, height: 540 }),
  clientWidth: 960, clientHeight: 540, offsetHeight: 20, childNodes: [], children: [], checkVisibility: () => false, contains: () => false,
  getContext: (kind: string) => (kind.startsWith('webgl') ? gl() : anything({ measureText: () => ({ width: 10 }) })), toDataURL: () => '',
});

const waiting: (() => void)[] = [];
/** The page's next frame. */
export const frame = (): void => waiting.splice(0).forEach(one => one());

Object.assign(globalThis, {
  document: anything({ createElement: element, createElementNS: element, createTextNode: element, hidden: false, fullscreenElement: null, addEventListener: () => {} }),
  window: globalThis, self: globalThis, devicePixelRatio: 1,
  requestAnimationFrame: (frame: () => void) => waiting.push(frame),
  ResizeObserver: class { observe() {} disconnect() {} },
  AudioContext: class { constructor() { return anything(); } },
  cancelAnimationFrame: () => {}, getComputedStyle: () => ({ rowGap: '6px' }), matchMedia: () => ({ matches: false }), HTMLElement: class {}, Node: class {}, Image: class {}, DOMRect: class {},
});
