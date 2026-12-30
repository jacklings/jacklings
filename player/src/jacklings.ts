// Who a scene is about, as its player shows them: the jacklings that entered, and a host that is seen (record's
// `figuresOf`), whether they are gone, and the order a film's credits name them in.

import { memberOf, type Member, type Credit, type StageShown } from '@jacklings/scene';
import type { Icon } from '@jacklings/looks';
import { figuresOf, type Line } from '@jacklings/record';

/** `number`: its id in the record. `entered`: the line it entered with. */
export type JacklingShown = Member & { entered: number; gone?: string };
export type Billed = JacklingShown & { note?: Credit };

export function jacklingsIn(lines: readonly Line[], members: readonly Member[]): JacklingShown[] {
  return figuresOf(lines).map(({ id, entered, died, left }) => {
    const member = memberOf(members, id), gone = died !== undefined ? 'died' : left !== undefined ? 'has left' : undefined;
    return { ...member, entered, ...gone && { gone } };
  });
}

export function billed(jacklings: readonly JacklingShown[], notes: readonly Credit[] = []): Billed[] {
  const rank = (number: number) => { const at = notes.findIndex(note => note.jackling === number); return at < 0 ? Infinity : at; };
  return jacklings.map(one => ({ ...one, note: notes[rank(one.number)] })).sort((a, b) => (rank(a.number) === rank(b.number) ? a.number - b.number : rank(a.number) < rank(b.number) ? -1 : 1));
}

/** The role it plays, where the stage gives that role an icon. */
export function roleIconOf(jackling: Member, roles: StageShown['roles']): { title: string; icon: Icon } | undefined {
  const role = 'role' in jackling ? roles[jackling.role] : undefined;
  return role?.icon === undefined ? undefined : { title: role.title, icon: role.icon };
}

/** The last line a jackling entered or did something with, while it lived. */
export function lastSeen(lines: readonly Line[], number: number): number {
  const one = figuresOf(lines).find(found => found.id === number), until = Math.min(lines.length, one?.died ?? Infinity);
  let seen = one?.entered ?? 0;
  for (let at = seen; at < until; at++) {
    const line = lines[at]!;
    if (line.type === 'act' && line.who === number) seen = at;
  }
  return seen;
}
