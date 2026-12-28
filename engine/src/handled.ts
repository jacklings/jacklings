// Whether an app of this computer opens a link: some app is registered for its scheme, as the system keeps that.

import { execFile } from 'node:child_process';
import { envForOthers } from './secrets.ts';

const LAUNCH_SERVICES = 'function run([scheme]) { ObjC.import("AppKit"); return !$.NSWorkspace.sharedWorkspace.URLForApplicationToOpenURL($.NSURL.URLWithString(scheme + ":")).isNil() }';

/** What the program printed, or null if it failed. */
const asked = (program: string, args: string[]) => new Promise<string | null>(resolve =>
  execFile(program, args, { env: envForOthers(), timeout: 5000, windowsHide: true }, (error, out) => resolve(error ? null : out.trim())));

const registered: (scheme: string) => Promise<boolean> =
  process.platform === 'darwin' ? async scheme => await asked('osascript', ['-l', 'JavaScript', '-e', LAUNCH_SERVICES, scheme]) === 'true'
  : process.platform === 'win32' ? async scheme => await asked('reg', ['query', `HKCR\\${scheme}`, '/v', 'URL Protocol']) !== null
  : async scheme => !!await asked('xdg-mime', ['query', 'default', `x-scheme-handler/${scheme}`]);

export async function handled(link: string): Promise<boolean> {
  const scheme = URL.parse(link)?.protocol.slice(0, -1);
  return !!scheme && registered(scheme);
}
