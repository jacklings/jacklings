// A program found by its name, as Windows and the other systems do, and of npm's batch files the file they start.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { NODE, programOn } from '../src/found.ts';

const TAIL = 'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & ';
const HEAD = '@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n';
/** As npm writes it for a script of Node, and for a program of its own. */
const SCRIPT = `${HEAD}\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n) ELSE (\r\n  SET "_prog=node"\r\n  SET PATHEXT=%PATHEXT:;.JS;=;%\r\n)\r\n\r\n${TAIL}"%_prog%"  "%dp0%\\node_modules\\@maker\\coder\\cli.js" %*\r\n`;
const NATIVE = `${HEAD}"%dp0%\\node_modules\\@maker\\coder\\bin\\coder.exe"   %*\r\n`;
/** As pnpm writes it. */
const PNPM = '@SETLOCAL\r\n@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe"  "%~dp0\\node_modules\\@maker\\coder\\cli.js" %*\r\n) ELSE (\r\n  @SET PATHEXT=%PATHEXT:;.JS;=;%\r\n  node  "%~dp0\\node_modules\\@maker\\coder\\cli.js" %*\r\n)\r\n';

function folderOf(files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), 'found-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text, { mode: 0o755 });
  }
  return folder;
}
const onWindows = (name: string, folders: string[], more: NodeJS.ProcessEnv = {}) => programOn(name, { Path: folders.join(';'), ...more }, true);

test('on Windows, of a batch file npm or pnpm made, the file it starts is started, a script with node, and no batch file', () => {
  const modules = { 'node_modules/@maker/coder/cli.js': '#!/usr/bin/env node\n', 'node_modules/@maker/coder/bin/coder.exe': 'MZ' };
  for (const batch of [SCRIPT, PNPM]) {
    const folder = folderOf({ ...modules, coder: '#!/bin/sh\n', 'coder.cmd': batch });
    assert.deepEqual(onWindows('coder', [folder]), [NODE, join(folder, 'node_modules', '@maker', 'coder', 'cli.js')]);
  }
  const folder = folderOf({ ...modules, 'coder.cmd': NATIVE });
  assert.deepEqual(onWindows('coder', [folder]), [join(folder, 'node_modules', '@maker', 'coder', 'bin', 'coder.exe')]);
});

test('on Windows, a batch file of another kind, or one whose file is gone, is passed over', () => {
  const other = folderOf({ 'coder.cmd': '@echo off\r\ncall something.exe %*\r\n' }), gone = folderOf({ 'coder.cmd': SCRIPT }), real = folderOf({ 'coder.exe': 'MZ' });
  assert.equal(onWindows('coder', [other, gone]), null);
  assert.deepEqual(onWindows('coder', [other, gone, real]), [join(real, 'coder.exe')]);
});

test('on Windows, the first folder wins, then the first ending of PATHEXT, whatever the case of either name; what Windows would need another program for is none', () => {
  const both = folderOf({ 'node_modules/@maker/coder/bin/coder.exe': 'MZ', 'coder.cmd': NATIVE, 'coder.exe': 'MZ', 'coder.js': '', 'only.js': '' }), later = folderOf({ 'coder.exe': 'MZ' });
  assert.deepEqual(onWindows('coder', ['', `"${both}"`, later]), [join(both, 'coder.exe')]);
  assert.deepEqual(onWindows('coder', [both], { PathExt: '.JS;.CMD;.EXE' }), [join(both, 'node_modules', '@maker', 'coder', 'bin', 'coder.exe')]);
  assert.deepEqual(onWindows('coder.exe', [both]), [join(both, 'coder.exe')]);
  assert.equal(onWindows('only', [both], { PATHEXT: '.JS' }), null);
  assert.deepEqual(programOn('coder', { PATH: later, Path: both }, true), [join(later, 'coder.exe')], 'PATH before Path, as Node starts it');
});

test('elsewhere, a program is the first file of its name that may be run', { skip: process.platform === 'win32' && 'no such modes' }, () => {
  const not = folderOf({}), yes = folderOf({ coder: '#!/bin/sh\n' });
  writeFileSync(join(not, 'coder'), 'text', { mode: 0o644 });
  assert.deepEqual(programOn('coder', { PATH: [not, yes].join(delimiter) }), [join(yes, 'coder')]);
  assert.equal(programOn('nowhere', { PATH: yes }), null);
});
