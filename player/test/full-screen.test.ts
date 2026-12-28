// Full screen, on a page that is made up: with the system's, without it, and with neither.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FullScreen } from '../src/full-screen.ts';

/** `system`: what the system does when asked for full screen of an element; none: it offers it not. */
function page({ system, popover = true }: { system?: 'gives' | 'refuses'; popover?: boolean }) {
  const doc = Object.assign(new EventTarget(), {
    fullscreenEnabled: system ? true : undefined, fullscreenElement: null as unknown, documentElement: { style: { overflow: 'clip' } },
    exitFullscreen: async () => { doc.fullscreenElement = null; doc.dispatchEvent(new Event('fullscreenchange')); },
  });
  const steps = [{ key: 'scene' }], moved: number[][] = [], win = Object.assign(new EventTarget(), { scrollX: 0, scrollY: 120, scrollTo: (...to: number[]) => { moved.push(to); } }), classes = new Set<string>();
  const view = {
    popover: null as string | null, open: false, classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
    ...system && { requestFullscreen: async () => { if (system === 'refuses') throw new TypeError('Not here.'); doc.fullscreenElement = view; doc.dispatchEvent(new Event('fullscreenchange')); } },
    ...popover && { showPopover: () => { assert.equal(view.popover, 'manual'); view.open = true; }, hidePopover: () => { view.open = false; } },
  };
  Object.assign(globalThis, { document: doc, window: win, history: {
    get state() { return steps.at(-1); }, pushState: (state: never) => { steps.push(state); }, back: () => { steps.pop(); win.dispatchEvent(new Event('popstate')); },
  } });
  const closing = new AbortController(), told: boolean[] = [];
  const full = new FullScreen(view as never, () => told.push(full.on), closing.signal);
  return { full, view, doc, steps, moved, classes, told, closing, settled: () => new Promise(setImmediate) };
}

test('where the system offers full screen, that is it', async () => {
  const { full, view, doc, steps, told } = page({ system: 'gives' });
  assert.deepEqual([full.offered, full.on], [true, false]);
  full.toggle();
  assert.deepEqual([full.on, doc.fullscreenElement === view, view.open, steps.length], [true, true, false, 1]);
  full.toggle();
  assert.deepEqual([full.on, told], [false, [true, false]]);
});

test('where it does not, the player fills the window, and the page under it rests', async () => {
  const { full, view, doc, steps, moved, classes, told } = page({});
  assert.equal(full.offered, true);
  full.toggle();
  assert.deepEqual([full.on, view.open, [...classes], doc.documentElement.style.overflow], [true, true, ['fills'], 'hidden']);
  assert.deepEqual(steps, [{ key: 'scene' }, { key: 'scene' }], 'a step at the same address, with what the page keeps there');
  full.toggle();
  assert.deepEqual([full.on, view.open, view.popover, classes.size, doc.documentElement.style.overflow, steps.length, told], [false, false, null, 0, 'clip', 1, [true, false]]);
  assert.deepEqual(moved, [[0, 120]], 'the page is where it was');
});

test('the way back leaves it, and it can be entered again', () => {
  const { full, view, steps, told } = page({});
  for (let times = 0; times < 2; times++) {
    full.toggle();
    history.back();
    assert.deepEqual([full.on, view.open, steps.length], [false, false, 1]);
  }
  assert.deepEqual(told, [true, false, true, false]);
});

test('where the system offers it and then refuses, the player fills the window', async () => {
  const { full, view, settled } = page({ system: 'refuses' });
  full.toggle();
  await settled();
  assert.deepEqual([full.on, view.open], [true, true]);
});

test('a player that goes while it fills the window gives the page back, and leaves its history alone', () => {
  const { full, view, doc, steps, closing } = page({});
  full.toggle();
  closing.abort();
  assert.deepEqual([full.on, view.open, doc.documentElement.style.overflow, steps.length], [false, false, 'clip', 2]);
});

test('where neither is possible, it is not offered', () => {
  const { full, view } = page({ popover: false });
  full.toggle();
  assert.deepEqual([full.offered, full.on, view.open], [false, false, false]);
});
