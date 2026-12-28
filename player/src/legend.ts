// The legend over the stage: a row for each jackling alive, with its colour, the logo of who made
// its AI, what it is called, and the icon of its role where the stage gives one. A click on one has the camera follow it.

import type { Above } from './above.ts';
import { logo, makerOf } from './brands.ts';
import type { StageShown } from '@jacklings/scene';
import { icon } from './icons.ts';
import { roleIconOf, type JacklingShown } from './jacklings.ts';
import { button, el } from './dom.ts';
import type { NamesShown } from './names.ts';
import type { Present } from './staged.ts';

export interface LegendShown {
  bodies: readonly Present[];
  jacklings: readonly JacklingShown[];
  roles: StageShown['roles'];
  lastDoing: Map<number, string>;
  aboves: Map<number, Above>;
  named: NamesShown['jacklings'];
  following: string | null;
}

export class Legend {
  readonly node = el('div', 'legend');
  private drawn = '';
  private shown: LegendShown | null = null;
  private readonly onPick: (body: string) => void;

  constructor(onPick: (body: string) => void) {
    this.onPick = onPick;
  }

  follow(body: string | null): void {
    if (this.shown) this.draw({ ...this.shown, following: body });
  }

  draw(shown: LegendShown): void {
    const { bodies, jacklings, roles, lastDoing, aboves, named, following } = this.shown = shown;
    const byNumber = new Map(jacklings.map(jackling => [jackling.number, jackling]));
    const rows = bodies.flatMap(body => {
      const jackling = body.dead ? undefined : byNumber.get(body.id);
      return jackling ? [{ body, jackling, role: roleIconOf(jackling, roles), doing: lastDoing.get(body.id), talks: !!aboves.get(body.id)?.talks, itself: named.get(body.id)?.itself }] : [];
    });
    const key = JSON.stringify([following, rows.map(({ jackling, role, doing, body, talks, itself }) => [jackling.number, jackling.name, jackling.model, jackling.look.colour, role, doing, body.key, talks, itself])]);
    if (key === this.drawn) return;
    this.drawn = key;
    this.node.replaceChildren(...rows.map(({ body, jackling, role, doing, talks, itself }) => {
      const follows = body.key === following;
      const who = button(`who${talks ? ' talks' : ''}${follows ? ' follows' : ''}`,
        [itself && `calls itself ${itself}`, jackling.model, doing && `last: ${doing}`, follows ? 'click to stop following' : 'click to follow'].filter(Boolean).join(' · '),
        el('span', 'swatch'), logo(makerOf(jackling.model), '', 18), el('b', '', itself ?? jackling.name),
        role ? Object.assign(el('span', 'role', icon(role.icon)), { title: role.title }) : null);
      who.style.setProperty('--place', jackling.look.colour);
      who.onclick = () => this.onPick(body.key);
      return who;
    }));
  }
}
