// The phases of a scene as a path in the bar: the one going on, with the time it has left where it counts down, and those to
// come after it. While the scene is recorded, the one going on can be ended there.

import { titleOf, type Phase, type Stretch } from '@jacklings/record';
import { Drawn, button, clock, el } from './dom.ts';
import { icon } from './icons.ts';

export interface PathShown {
  phase: Stretch;
  /** Seconds, of a phase that counts down. */
  left?: number;
  coming: readonly Phase[];
  /** It is the one being recorded now, and can be ended. */
  endable: boolean;
}

export class PhasePath {
  private readonly title = el('span', 'title');
  private readonly left = el('span', 'left');
  private readonly skip = button('skip-phase', 'End this phase now', icon('skip-forward'));
  private readonly going = el('li', 'going', this.title, this.left, this.skip);
  readonly node = el('ol', 'phases', this.going);
  private readonly drawn = new Drawn();
  private from = -1;
  /** The line that began the phase it was asked to end. */
  private ending = -1;

  /** `end`: ends the phase being recorded, and says whether it did. */
  constructor(end: () => Promise<boolean>) {
    this.node.setAttribute('aria-label', 'Phases');
    this.going.setAttribute('aria-current', 'step');
    this.skip.setAttribute('aria-label', this.skip.title);
    this.skip.onclick = async () => {
      const from = this.ending = this.from;
      this.drawSkip();
      // Ended, it stays so until the next phase is here: a second click would end that one.
      if (!await end() && this.ending === from) this.forget();
    };
  }

  /** Another scene comes. */
  forget(): void {
    this.ending = -1;
    this.drawSkip();
  }

  draw(shown: PathShown | undefined): void {
    this.node.hidden = !shown;
    if (!shown) return;
    const { phase, left, coming, endable } = shown;
    this.from = phase.from;
    this.drawSkip();
    this.skip.hidden = !endable;
    this.drawn.changed('title', titleOf(phase), () => { this.title.textContent = titleOf(phase); });
    const said = left === undefined ? '' : ` · ${clock(Math.ceil(left))} left`;
    this.drawn.changed('left', said, () => { this.left.textContent = said; this.left.hidden = !said; });
    this.drawn.changed('coming', JSON.stringify(coming.map(titleOf)), () =>
      this.node.replaceChildren(this.going, ...coming.map(one => el('li', 'coming', icon('chevron-right'), el('span', 'title', titleOf(one))))));
  }

  private drawSkip(): void {
    this.skip.disabled = this.ending === this.from && this.from >= 0;
  }
}
