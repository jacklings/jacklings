// Our secrets: kept in files only their owner may read, and out of the environment of programs that are not ours.

import { writeWhole } from './files.ts';

/** Where GitHub gives a workflow's job its OIDC token, and what it is asked with: set only for a job that may ask (`id-token: write`). */
export const TOKEN_REQUEST = { url: 'ACTIONS_ID_TOKEN_REQUEST_URL', token: 'ACTIONS_ID_TOKEN_REQUEST_TOKEN' } as const;

/** What only we are started with: our secrets, and what makes the app run us as Node. */
const OURS = [...Object.values(TOKEN_REQUEST), 'ELECTRON_RUN_AS_NODE'];

/** The environment for a program that is not ours, an AI's or a project's: ours, without what is only ours, with `more`. */
export function envForOthers(more: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const env = { ...process.env, ...more };
  for (const key of OURS) delete env[key];
  return env;
}

/** Writes a file only its owner may read, even one that was there before. */
export const writeSecret = (path: string, text: string): void => writeWhole(path, text, 0o600);
