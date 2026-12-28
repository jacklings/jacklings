// The panel about a scene: its name, and three pages to choose from: about it, its jacklings, and its
// script. Its top stays while the page under it scrolls.

import { named } from '@jacklings/scene';
import { button, el } from '../dom.ts';
import { icon } from '../icons.ts';
import { aboutPage } from './about.ts';
import { jacklingsPage } from './jacklings.ts';
import { Script } from './script.ts';
import type { InfoAsks, InfoShown, Used } from './shown.ts';

type Tab = 'about' | 'jacklings' | 'script';
const TABS: Record<Tab, string> = { about: 'About', jacklings: 'Jacklings', script: 'Script' };

export class Panel {
  readonly top = el('div', 'top');
  readonly pane = el('div', 'pane');
  readonly node = el('aside', 'info', this.top, this.pane);
  open = false;
  tab: Tab = 'about';
  private picked: number | null = null;
  private readonly script = new Script();
  private readonly root: HTMLElement;
  private readonly asks: InfoAsks & { close(): void };

  constructor(root: HTMLElement, asks: InfoAsks & { close(): void }) {
    this.root = root;
    this.asks = asks;
    this.node.hidden = true;
    this.node.setAttribute('aria-label', 'About this scene');
  }

  clear(): void {
    this.picked = null;
    this.script.scrollTo = null;
  }

  draw(shown: InfoShown | null): void {
    this.node.hidden = !this.open;
    if (!this.open || !shown) return;
    const { bundle } = shown, close = button('close', 'Close', icon('x'));
    close.onclick = () => this.asks.close();
    const tabs = el('div', 'tabs', ...(Object.keys(TABS) as Tab[]).map(name => {
      const tab = button(`tab${this.tab === name ? ' on' : ''}`, '', TABS[name]);
      tab.onclick = () => { this.tab = name; this.pane.scrollTop = 0; this.asks.redraw(); };
      return tab;
    }));
    this.root.classList.toggle('scripting', this.tab === 'script');
    const top = [close, el('h2', '', named(bundle.about, bundle.layers)), tabs];
    if (this.tab === 'script') {
      const { page, bar } = this.script.page(shown, this.pane, this.asks);
      this.top.replaceChildren(...top, bar);
      this.pane.replaceChildren(page);
      return;
    }
    const usage = Object.entries(bundle.usage).map(([number, used]): Used => ({ ...used, number: Number(number) }));
    this.top.replaceChildren(...top);
    this.pane.replaceChildren(...this.tab === 'jacklings'
      ? [jacklingsPage(shown, usage, this.picked, { ...this.asks, pick: number => { this.picked = number; this.asks.redraw(); } })]
      : aboutPage(shown, usage, this.asks).filter((part): part is Node | string => part !== false && part != null));
  }

  mark(step: number, scroll: boolean, stays: boolean): void {
    if (this.open && this.tab === 'script') this.script.mark(this.pane, step, scroll, stays);
  }

  ease(toward: (from: number, to: number, close: number) => number): void {
    if (!this.open) this.script.scrollTo = null;
    else this.script.ease(this.pane, toward);
  }
}
