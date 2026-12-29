// `npm create jacklings` runs @jacklings/create's command, as it is.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('the front makes the project @jacklings/create makes', () => {
  const at = mkdtempSync(join(tmpdir(), 'create-'));
  assert.match(execFileSync(process.execPath, [join(import.meta.dirname, '..', 'index.js'), 'river', '--no-install'], { cwd: at, encoding: 'utf8' }), /npm run studio/);
  assert.ok(existsSync(join(at, 'river', 'AGENTS.md')));
});
