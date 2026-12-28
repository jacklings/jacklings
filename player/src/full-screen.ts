// The player over the whole screen: by the system's full screen where it offers that for an element, else (as on an iPhone,
// which has it for videos only) by filling the window, above the page. One state, whichever way it came about.

export class FullScreen {
  private readonly view: HTMLElement;
  private readonly changed: () => void;
  /** While it fills the window: ends that. */
  private filling: AbortController | null = null;

  /** `changed`: it was entered or left; `closing`: the player goes. */
  constructor(view: HTMLElement, changed: () => void, closing: AbortSignal) {
    this.view = view;
    this.changed = changed;
    document.addEventListener('fullscreenchange', changed, { signal: closing });
    closing.addEventListener('abort', () => this.filling?.abort());
  }

  get offered(): boolean { return !!document.fullscreenEnabled || this.fillsWindow; }
  get on(): boolean { return !!this.filling || document.fullscreenElement === this.view; }

  /** In the top layer, as a popover, nothing of the page lies over it, clips it or holds it in place. */
  private get fillsWindow(): boolean { return typeof this.view.showPopover === 'function'; }

  toggle(): void {
    if (this.on) this.leave();
    else if (document.fullscreenEnabled) this.view.requestFullscreen().catch(() => this.fill());
    else this.fill();
  }

  leave(): void {
    if (this.filling) history.back();
    else if (this.on) void document.exitFullscreen();
  }

  /** The way back leaves it, as it leaves the system's: so it is a step of the history, at the same address. */
  private fill(): void {
    if (this.filling || !this.fillsWindow) return;
    const { view } = this, page = document.documentElement.style, { overflow } = page, { scrollX, scrollY } = window;
    this.filling = new AbortController();
    history.pushState(history.state, '');
    // Without the view in it the page is shorter meanwhile, and may have moved.
    window.addEventListener('popstate', () => { this.filling?.abort(); window.scrollTo(scrollX, scrollY); }, { signal: this.filling.signal });
    this.filling.signal.addEventListener('abort', () => {
      this.filling = null;
      page.overflow = overflow;
      view.hidePopover();
      view.popover = null;
      view.classList.remove('fills');
      this.changed();
    });
    page.overflow = 'hidden';
    view.classList.add('fills');
    view.popover = 'manual';
    view.showPopover();
    this.changed();
  }
}
