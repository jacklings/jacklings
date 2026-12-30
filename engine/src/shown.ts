// What a scene says of its stage to whoever plays it.

import type { StageShown } from '@jacklings/scene';
import { usual, type Settings, type StageDefinition } from '@jacklings/host';

/** Never its points: a scene reaches the AIs of lenses, and points are for people only. */
export function stageShown(definition: StageDefinition): StageShown {
  return {
    card: { title: definition.title, about: definition.about, teaser: definition.teaser, ...definition.watch !== undefined && { watch: definition.watch } }, rules: definition.rules, ends: definition.ends, ...definition.wins !== undefined && { wins: definition.wins },
    settings: Object.fromEntries(Object.entries(usual(definition.settings as Settings)).map(([setting, value]) => [setting, { title: definition.settings[setting]!.title, usual: value }])),
    roles: Object.fromEntries(Object.entries(definition.roles).map(([role, { title, icon }]) => [role, { title, ...icon !== undefined && { icon } }])),
  };
}
