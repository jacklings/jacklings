// The docs read as a wiki: every relative link names a page of them, and a heading on it.
import assert from 'node:assert/strict';
import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const HERE = join(import.meta.dirname, '..');
const pages = readdirSync(HERE).filter(file => file.endsWith('.md'));
const anchor = (heading: string) => heading.toLowerCase().replace(/[^\w\- ]/g, '').replaceAll(' ', '-');
const anchorsOf = (path: string) => new Set([...readFileSync(path, 'utf8').matchAll(/^#+ (.+)$/gm)].map(([, heading]) => anchor(heading!)));

/** What is published to npm names a file here by its whole address. */
const ROOT = join(HERE, '..'), OURS = 'https://github.com/jacklings/jacklings/blob/main/';

/** Every link of a page to a file of the repository names one that is there, and a heading on it. */
function linksOf(page: string): string[] {
  const at = join(ROOT, page);
  return [...readFileSync(at, 'utf8').matchAll(/\]\(([^)]+)\)/g)].map(([, target]) => target!).filter(target => target.startsWith(OURS) || !/^[a-z]+:/.test(target)).map(target => {
    const [file, heading] = target.replace(OURS, '').split('#'), path = target.startsWith(OURS) ? join(ROOT, file!) : file ? join(dirname(at), file) : at;
    assert.ok(existsSync(path), `${page}: ${target}`);
    if (heading) assert.ok(anchorsOf(path).has(heading), `${page}: ${target}`);
    return path;
  });
}

test('every link of the docs names a page, and a heading on it; without its whole address, one of the docs', () => {
  for (const page of pages) {
    linksOf(join('docs', page));
    assert.doesNotMatch(readFileSync(join(HERE, page), 'utf8'), /\]\((?![a-z]+:)[^)#]*\//, `${page}: another folder, which a project does not have`);
  }
});

test('every link of OVERVIEW.md, DEVELOPING.md and each README names a file of the repository, and a heading on a page of it', () => {
  for (const page of ['OVERVIEW.md', 'DEVELOPING.md', ...globSync('{*/,}README.md', { cwd: ROOT })]) linksOf(page);
});

test('the index names every page', () => {
  const named = linksOf('docs/README.md');
  for (const page of pages.filter(page => page !== 'README.md')) assert.ok(named.includes(join(HERE, page)), page);
});
