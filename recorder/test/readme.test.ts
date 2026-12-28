// The README says of each AI what its adapter says (`noOwnTools`): how it is started without tools of its own, and what shows it.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { aisIn } from '@jacklings/engine';

test('the README says how each AI is started without tools of its own, and what shows it', () => {
  const titles = new Map<string, string[]>();
  for (const { title, noOwnTools: { how, shown } } of Object.values(aisIn(mkdtempSync(join(tmpdir(), 'ais-'))).kinds)) {
    const said = `${how} | ${shown}`;
    titles.set(said, [...titles.get(said) ?? [], title]);
  }
  const rows = [...titles].map(([said, names]) => `| ${names.join(', ')} | ${said} |`).join('\n');
  assert.ok(readFileSync(join(import.meta.dirname, '..', 'README.md'), 'utf8').includes(rows), `The table is:\n${rows}`);
});
