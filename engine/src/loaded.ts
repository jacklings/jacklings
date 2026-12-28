// A stage or a lens, loaded: its rules run in the sandbox, and what it holds is the same StageDefinition and
// LensDefinition one run directly is.

import { API, buildOf, hostEnd, type Built, type Held } from '@jacklings/host';
import type { Edition } from '@jacklings/scene';
import { authoredIn, sandboxed, USUAL_LIMITS, type Limits } from './sandbox.ts';

export interface Loaded extends Held {
  edition: Edition;
  /** A scene still running on it breaks. */
  close(): void;
}

export function opened(rules: string, limits: Limits = USUAL_LIMITS): Held & { close(): void } {
  const end = hostEnd(authoredIn(rules)), sandbox = sandboxed(rules, end.receive, limits, end.stopped);
  try {
    return { ...end.open(sandbox.wire), close: sandbox.close };
  } catch (error) {
    sandbox.close();
    throw error;
  }
}

export function loaded(built: Pick<Built, 'manifest' | 'rules'>, limits: Limits = USUAL_LIMITS): Loaded {
  const { api } = built.manifest;
  if (api !== API) throw new Error(`It was built for host interface ${String(api)}, and this engine keeps to ${API}: build it again from its source.`);
  return { ...opened(built.rules, limits), edition: { id: built.manifest.id, version: built.manifest.version, build: buildOf(built) } };
}
