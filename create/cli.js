#!/usr/bin/env node
// `npm create jacklings <name>`: makes the project in the folder it runs in, and installs it as the recorder does
// (`jacklings install`), which knows where its JackPacks come from; with `--no-install`, only makes it.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { create, problemOf } from './create.js';

const given = process.argv.slice(2), [name = ''] = given.filter(word => word !== '--no-install');
const problem = problemOf(name, process.cwd());
if (problem) {
  console.error(problem);
  process.exit(1);
}
const folder = create(name, process.cwd());
const { version } = /** @type {{ version: string }} */ (JSON.parse(readFileSync(join(import.meta.dirname, 'package.json'), 'utf8')));
const INSTALL = `npm exec --yes --ignore-scripts --package=@jacklings/recorder@${version} -- jacklings install`;

console.log(`Your project is in ${folder}.`);
if (!given.includes('--no-install')) {
  // A shell finds npm on every system: on Windows it is npm.cmd, which only a shell runs.
  const { status } = spawnSync(INSTALL, { cwd: folder, shell: true, stdio: 'inherit' });
  if (status !== 0) {
    console.error(`It is not installed yet. To try again, in its folder:\n\n  ${INSTALL}\n`);
    process.exit(1);
  }
}
console.log(`Now open your AI in it and tell it what you want: it reads AGENTS.md. Or by hand:\n\n  cd ${name}\n${given.includes('--no-install') ? `  ${INSTALL}\n` : ''}  npm test\n  npm run studio\n`);
