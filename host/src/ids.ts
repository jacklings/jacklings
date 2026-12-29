// How what is on a shelf of the platform is called: a stage and a lens `author/name`, a JackPack by its npm name, `@author/name`.

import { ID } from '@jacklings/scene';
import type { Shelf } from './built.ts';
import { isAuthorsPack } from './jackpack.ts';

const isOfKind = (id: unknown): boolean => typeof id === 'string' && ID.test(id);
const IDS: Record<Shelf, (id: unknown) => boolean> = { stage: isOfKind, lens: isOfKind, jackpack: isAuthorsPack };

/** Whether something on this shelf can be called so. Who may publish under the id is not asked. */
export const isId = (shelf: Shelf, id: unknown): id is string => IDS[shelf](id);
