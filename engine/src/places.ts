// Where Jacklings keeps things on a computer, by the platform it works with. With ours they have their plain names; with
// any other, one on this computer or a staging one, names of their own, so what one tries never meets what one has made.
// Without the rest of the engine: whoever needs only this imports `@jacklings/engine/places`.

import { homedir } from 'node:os';
import { join } from 'node:path';

const OURS = 'https://jacklings.ai';

/** The platform this process works with: JACKLINGS_PLATFORM when set, else ours. */
export const platformHere = (): string => process.env.JACKLINGS_PLATFORM || OURS;

export const isLive = (platform: string): boolean => URL.parse(platform)?.origin === OURS;

/** What something of this name is called with this platform. */
export const nameFor = (name: string, platform: string): string => (isLive(platform) ? name : `${name}-dev`);

/** The home folder, all the recorder keeps: `~/.jacklings` or `~/.jacklings-dev`; JACKLINGS_HOME, when set, wins. */
export const homeFor = (platform: string, user = homedir()): string => process.env.JACKLINGS_HOME || join(user, nameFor('.jacklings', platform));

/** Where a person's own projects go when they choose no place: `~/Jacklings` or `~/Jacklings-dev`. */
export const projectsFor = (platform: string, user = homedir()): string => join(user, nameFor('Jacklings', platform));
