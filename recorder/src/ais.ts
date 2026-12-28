// The AIs there could be on this computer and how far each is set up, and keeping an API key,
// which is tried before it is kept.

import { installs, type Ais, type Setup } from '@jacklings/engine';
import { REFUSED, said, saidWhole } from '@jacklings/host';

const TRIED_FOR = 90_000;

export function setups(ais: Ais): Promise<Record<string, unknown>[]> {
  return Promise.all(Object.entries(ais.kinds).map(async ([kind, mind]) => ({
    kind, title: mind.title, about: mind.about, site: mind.site, local: !!mind.local,
    installs: installs(mind), needsNode: !!mind.npmPackage, logs: !!mind.login, keys: mind.keys ? await mind.keys.kept() : null,
    ...await mind.setup().catch((): Setup => ({ there: false })),
  })));
}

/** A key that does not work is forgotten again. Says why it does not, or null. */
export async function keepKey(ais: Ais, kind: string, provider: string, key: string): Promise<string | null> {
  const mind = ais.kinds[kind];
  if (!mind?.keys) return `${mind?.title ?? kind} takes no API keys.`;
  await mind.keys.keep(provider, key);
  const model = (await mind.providers().catch(() => [])).find(found => found.id === provider)?.models[0];
  const tried = model
    ? await ais.ask(`${kind}/${model.id}`, 'Answer with the one word: ready', { most: TRIED_FOR })
      .then(() => null, (error: unknown) => (said(error) === REFUSED.late ? `No answer within ${TRIED_FOR / 1000} seconds.` : saidWhole(error)))
    : `${mind.title} has no models for this provider.`;
  if (!tried) return null;
  await mind.keys.forget(provider);
  return `The key did not work. ${provider} said: ${tried}`;
}
