// A scene read from outside, as a bundle of the format of now: one of an older format is upgraded first, what is not right is left out, and a record that is not sound is refused.

import { checkedLooks, isIcon } from '@jacklings/looks';
import { checked, isEndedBy } from '@jacklings/record';
import { ID } from './ids.ts';
import { layered } from './layer.ts';
import { mindUsageOf } from './usage.ts';
import { EMPTY_STAGE, FORMAT, NO_SCENE, isState, type About, type Bundle, type Member, type StageShown } from './bundle.ts';
import { recordHash } from './hash.ts';
import { isLook } from './look.ts';
import { coverBytes } from './cover.ts';
import { upgraded } from './upgrade.ts';

const read = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;

/** Of an older format, brought up to date first. Throws if it is no scene, if its record is not sound, or if it is of a format to come. */
export function checkedBundle(raw: unknown): Bundle {
  const given = raw as Record<string, unknown> | null;
  if (!given || typeof given !== 'object' || !Array.isArray(given.jacklings) || !given.about || typeof given.about !== 'object') throw new Error(NO_SCENE);
  return checkedNow(upgraded(given));
}

function checkedNow(given: Record<string, unknown>): Bundle {
  if (given.format !== FORMAT || !Array.isArray(given.jacklings) || !Array.isArray(given.record)) throw new Error(NO_SCENE);
  const record = checked(given.record), { looks } = checkedLooks(given.looks);
  return {
    format: FORMAT, about: about(given.about), jacklings: given.jacklings.flatMap(one => member(one) ?? []),
    stage: stageShown(given.stage), looks, record,
    layers: (Array.isArray(given.layers) ? given.layers : []).filter(layer => read(layer).of === recordHash(record)).flatMap(layer => layered(layer, record, looks) ?? []),
    usage: Object.fromEntries(Object.entries(read(given.usage)).filter(([jackling, used]) => /^\d+$/.test(jackling) && used && typeof used === 'object').map(([jackling, used]) => [jackling, mindUsageOf(used, record.length)])),
    cover: coverBytes(given.cover) ? given.cover as string : null,
  };
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const count = (value: unknown): number => (Number.isInteger(value) ? value as number : 0);
const each = <One>(found: unknown, one: (raw: Record<string, unknown>) => One): Record<string, One> =>
  Object.fromEntries(Object.entries(read(found)).filter(([, raw]) => raw && typeof raw === 'object').map(([name, raw]) => [name, one(read(raw))]));


function about(raw: unknown): About {
  const given = read(raw), from = read(given.stage), ended = read(given.ended);
  return {
    id: text(given.id), ...ID.test(text(from.id)) && { stage: { id: text(from.id), version: count(from.version), build: text(from.build) } },
    ...typeof given.title === 'string' && { title: given.title }, ...typeof given.teaser === 'string' && { teaser: given.teaser },
    state: isState(given.state) ? given.state : 'done',
    ended: typeof ended.why === 'string' && isEndedBy(ended.by) ? { why: ended.why, by: ended.by } : null,
  };
}

function stageShown(raw: unknown): StageShown {
  const given = read(raw), card = read(given.card), watch = text(card.watch), wins = text(given.wins);
  return {
    ...EMPTY_STAGE, card: { title: text(card.title), about: text(card.about), teaser: text(card.teaser), ...watch && { watch } },
    rules: Array.isArray(given.rules) ? given.rules.filter(rule => typeof rule === 'string') : [], ends: text(given.ends), ...wins && { wins },
    settings: each(given.settings, one => ({ title: text(one.title), usual: one.usual })),
    roles: each(given.roles, one => ({ title: text(one.title), ...isIcon(one.icon) && { icon: one.icon } })),
  };
}

/** Left out without a name, a sound look, or the actor it plays or the setting it came from. */
function member(raw: unknown): Member | null {
  const given = read(raw), look = given.look;
  if (!text(given.name) || !isLook(look) || (!Number.isInteger(given.actor) && !text(given.setting))) return null;
  const who = { number: count(given.number), name: text(given.name), model: text(given.model),
                look: { ...look.hat && { hat: look.hat }, ...look.glasses && { glasses: look.glasses }, head: look.head, body: look.body, colour: look.colour } };
  return Number.isInteger(given.actor) ? { ...who, actor: given.actor as number, role: text(given.role) } : { ...who, setting: text(given.setting) };
}
