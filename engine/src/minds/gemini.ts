// Gemini through Antigravity (`agy`, Google's agent program) with the person's Google login, over
// ACP (see acp.ts). It has its own --gemini-dir; the login itself is kept by the system's keychain.
// It plays as an agent of ours there, which has no tools; test/gemini.test.ts asks the program itself.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeWhole } from '../files.ts';
import type { MindKind } from '../mind.ts';
import type { Programs } from '../programs.ts';
import { acp } from './acp.ts';

/** By the first word of a model's id ("gemini-3.8-flash-low"). */
const MAKERS: Record<string, { id: string; title: string }> = {
  gemini: { id: 'google', title: 'Gemini' },
  claude: { id: 'anthropic', title: 'Claude' },
  gpt: { id: 'openai', title: 'OpenAI' },
};

/** Google's list of updates: the newest binary and its hash, for each kind of computer. The address is the one Google's own
 *  install script has (https://antigravity.google/cli/install.sh, DOWNLOAD_BASE_URL). */
const MANIFEST = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests';
const PLATFORM = `${process.platform === 'win32' ? 'windows' : process.platform}_${process.arch === 'x64' ? 'amd64' : process.arch}`;

const AGENT = 'jackling';
/** `tools: []`: its shell, files, web and subagents are unknown to it. */
const JACKLING = `---
name: ${AGENT}
description: Has the tools of its stage only.
mainAgent: true
subagent: false
excludeDefaultComponents: true
tools: []
---
You have the tools of the server world only.
`;

/** Antigravity takes its usual agent, with all tools, where it does not know ours: these it refuses in every mode, and
 *  asks before all else. */
const REFUSING = {
  agentMode: '', toolPermission: 'strict',
  permissions: { deny: ['read_file', 'write_file', 'command', 'unsandboxed', 'read_url', 'execute_url', 'download_url'].map(action => `${action}(*)`) },
};

const CALLS = 'call_mcp_tool';
/** Any other name than this one, for expressions that cannot look ahead. */
const notNamed = (name: string) => `^(?:${[...name].map((letter, at) => `${name.slice(0, at)}(?:[^${letter}].*)?`).join('|')}|${name}.+)$`;
/** Asked before each tool it runs, also those its settings cannot name. It fails open, so it is not all there is. */
const HOOKS = {
  stage: { PreToolUse: [{ matcher: notNamed(CALLS), hooks: [{ type: 'command', command: process.platform === 'win32' ? 'echo {"decision":"deny"}' : `echo '{"decision":"deny"}'` }] }] },
};

const kept = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
const keep = (file: string, text: string): void => { if (kept(file) !== text) writeWhole(file, text); };

/** The file's settings with ours in them; ours alone, where it cannot be read. */
function settingsWith(file: string): string {
  let there: object = {};
  try { there = JSON.parse(kept(file) || '{}'); } catch { /* damaged: written anew */ }
  return `${JSON.stringify({ ...there, ...REFUSING }, null, 2)}\n`;
}

export function gemini(programs: Programs): MindKind {
  const folder = join(programs.folder, 'gemini');
  return acp({
    title: 'Gemini',
    about: 'Your Google account, through Antigravity.',
    site: 'https://antigravity.google/docs/cli/reference',
    noOwnTools: {
      how: 'Plays as an agent with an empty list of tools; every other tool is refused by its hook and its settings too, and it is stopped where it runs one all the same.',
      shown: 'A test runs the program itself, with a model that calls its tools.',
    },
    program: 'agy',
    args: ['acp'],
    account: 'Google',
    paid: 'subscription',

    maker(model) {
      const word = model.split('-')[0]!;
      return MAKERS[word] ?? { id: word, title: word };
    },

    async install() {
      const answer = await fetch(`${MANIFEST}/${PLATFORM}.json`);
      if (!answer.ok) throw new Error('Antigravity is not made for this computer.');
      const { url, sha512 } = await answer.json() as { url: string; sha512: string };
      await programs.place('agy', url, sha512);
    },

    bare({ knows }) {
      const settings = join(folder, 'antigravity-cli', 'settings.json');
      keep(join(folder, 'config', 'agents', `${AGENT}.md`), JACKLING);
      keep(settings, settingsWith(settings));
      keep(join(folder, 'config', 'hooks.json'), `${JSON.stringify(HOOKS, null, 2)}\n`);
      return {
        args: ['--gemini-dir', folder, '--include-default-customizations=false', '--disable-telemetry', '--agent', AGENT],
        meta: { antigravity: { systemPrompt: { append: knows } } },
      };
    },

    calls: ({ name, args } = {}) => (name === CALLS ? { server: args?.ServerName, tool: args?.ToolName } : null),
    stays: [CALLS, 'list_resources', 'read_resource', 'manage_task'],

    signIn: methods => methods.find(method => method.id === 'oauth-personal')?.id,
  }, programs);
}
