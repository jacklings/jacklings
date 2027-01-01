// Says in the bar that the scene is being recorded, and ends it: a click asks once, in the same place, before it does.

import { button, el } from './dom.ts';

export class LiveMark {
  private readonly live = button('live-mark', 'This scene is being recorded. Click to end it.', el('span', 'dot'), 'Live', el('span', 'square'));
  private readonly yes = button('pill danger', 'The scene ends now, and no other phase comes. No lens runs then: you can start one yourself.', 'End it');
  private readonly no = button('pill', '', 'Keep recording');
  private readonly question = el('span', 'question', el('span', '', 'End the scene for good?'), this.yes, this.no);
  readonly node = el('span', 'recording', this.live, this.question);

  /** `end`: ends the scene, and says whether it did. */
  constructor(end: () => Promise<boolean>) {
    this.live.setAttribute('aria-label', 'Live: end the scene');
    this.question.setAttribute('role', 'group');
    this.question.setAttribute('aria-label', 'End the scene for good?');
    this.question.hidden = true;
    this.live.onclick = () => {
      this.ask(true);
      this.no.focus();
    };
    this.no.onclick = () => this.keep();
    this.yes.onclick = async () => {
      this.ask(false);
      this.live.disabled = true;
      if (!await end()) this.live.disabled = false;
    };
  }

  get asks(): boolean { return !this.node.hidden && !this.question.hidden; }
  /** Whether the keys pressed there are its own. */
  holds(target: Node | null): boolean { return this.asks && this.question.contains(target); }

  /** The scene is not ended. */
  keep(): void {
    this.ask(false);
    this.live.focus();
  }

  /** Another scene comes. */
  forget(): void {
    this.ask(false);
    this.live.disabled = false;
  }

  draw(recording: boolean): void {
    this.node.hidden = !recording;
  }

  private ask(asks: boolean): void {
    this.question.hidden = !asks;
    this.live.hidden = asks;
  }
}
