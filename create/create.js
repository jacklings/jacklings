// A project to write stages in, made from the template by its name: the rule for the name, and the making.

import { cpSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const NAME = /^[a-z0-9][a-z0-9-]*$/;
/** The folder of a project its own JackPacks are written in, each in a folder of its own: npm links each as a workspace. */
export const WRITTEN = 'jackpacks';
/** The folder of a project the `.jackpack` files added from others are kept in, which its package.json depends on. */
export const ADDED = 'added';
/** The files of the template written filled: `{name}` the project's name, `{version}` the version, `{written}` and
 * `{added}` the folders of its JackPacks. */
const FILLED = ['package.json', 'README.md', 'AGENTS.md'];

/**
 * Why this is no name for a project, in a sentence for the person; null if it is one.
 * @param {string} name
 * @returns {string | null}
 */
export const nameProblem = name => NAME.test(name) ? null : 'Which name? In small letters, digits and hyphens.';

/**
 * Why no project of this name can be made in `parent`, in a sentence for the person; null if it can.
 * @param {string} name
 * @param {string} parent
 * @returns {string | null}
 */
export function problemOf(name, parent) {
  const folder = resolve(parent, name);
  return nameProblem(name) ?? (existsSync(folder) ? `There is ${folder} already.` : null);
}

/**
 * Makes the project in `<parent>/<name>`; throws with the sentence of {@link problemOf}.
 * @param {string} name
 * @param {string} parent
 * @returns {string} its folder
 */
export function create(name, parent) {
  const problem = problemOf(name, parent);
  if (problem) throw new Error(problem);
  const folder = resolve(parent, name), template = join(import.meta.dirname, 'template');
  const { version } = /** @type {{ version: string }} */ (JSON.parse(readFileSync(join(import.meta.dirname, 'package.json'), 'utf8')));
  /** @param {string} text */
  const filled = text => text.replaceAll('{name}', name).replaceAll('{version}', version).replaceAll('{written}', WRITTEN).replaceAll('{added}', ADDED);
  cpSync(template, folder, { recursive: true });
  // npm leaves a .gitignore out of a package: it comes as gitignore.
  renameSync(join(folder, 'gitignore'), join(folder, '.gitignore'));
  for (const file of FILLED) writeFileSync(join(folder, file), filled(readFileSync(join(template, file), 'utf8')));
  return folder;
}
